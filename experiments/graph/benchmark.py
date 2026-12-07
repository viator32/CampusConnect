#!/usr/bin/env python3
"""Compare the same recommendation query against two local, synthetic DBs."""
import argparse
from collections import Counter, defaultdict
from dataclasses import dataclass
import math
import random
from statistics import median
from time import perf_counter
from uuid import uuid4

FIXTURE_DATABASE = "campus_graph_bench"
FIXTURE_PASSWORD = "local-campus-bench"
SQL = """
    SELECT candidate.club_id, COUNT(DISTINCT peers.student_id) AS score
    FROM bench_memberships mine
    JOIN bench_memberships peers ON peers.club_id = mine.club_id
    JOIN bench_memberships candidate ON candidate.student_id = peers.student_id
    WHERE mine.student_id = %(student_id)s
      AND peers.student_id <> %(student_id)s
      AND NOT EXISTS (
          SELECT 1 FROM bench_memberships already
          WHERE already.student_id = %(student_id)s
            AND already.club_id = candidate.club_id
      )
    GROUP BY candidate.club_id
    ORDER BY score DESC, candidate.club_id ASC
    LIMIT %(top_k)s
"""
CYPHER = """
    MATCH (target:BenchStudent {run_id: $run_id, id: $student_id})
          -[:BENCH_MEMBER_OF]->(:BenchClub)<-[:BENCH_MEMBER_OF]-
          (peer:BenchStudent)-[:BENCH_MEMBER_OF]->(candidate:BenchClub)
    WHERE peer <> target AND NOT (target)-[:BENCH_MEMBER_OF]->(candidate)
    RETURN candidate.id AS club_id, count(DISTINCT peer) AS score
    ORDER BY score DESC, club_id ASC
    LIMIT $top_k
"""
SQL_TWO_LAYERS = """
    WITH direct_peers AS MATERIALIZED (
        SELECT DISTINCT peer.student_id
        FROM bench_memberships mine
        JOIN bench_memberships peer ON peer.club_id = mine.club_id
        WHERE mine.student_id = %(student_id)s AND peer.student_id <> %(student_id)s
    ), indirect_peers AS (
        SELECT DISTINCT second.student_id
        FROM direct_peers first
        JOIN bench_memberships bridge ON bridge.student_id = first.student_id
        JOIN bench_memberships second ON second.club_id = bridge.club_id
        WHERE second.student_id <> %(student_id)s
          AND NOT EXISTS (
              SELECT 1 FROM direct_peers direct
              WHERE direct.student_id = second.student_id
          )
    )
    SELECT candidate.club_id, COUNT(*) AS score
    FROM indirect_peers peer
    JOIN bench_memberships candidate ON candidate.student_id = peer.student_id
    WHERE NOT EXISTS (
        SELECT 1 FROM bench_memberships already
        WHERE already.student_id = %(student_id)s
          AND already.club_id = candidate.club_id
    )
    GROUP BY candidate.club_id
    ORDER BY score DESC, candidate.club_id ASC
    LIMIT %(top_k)s
"""
CYPHER_TWO_LAYERS = """
    MATCH (target:BenchStudent {run_id: $run_id, id: $student_id})
          -[:BENCH_MEMBER_OF]->(:BenchClub)<-[:BENCH_MEMBER_OF]-(first:BenchStudent)
    WHERE first <> target
    WITH target, collect(DISTINCT first) AS direct
    UNWIND direct AS first
    MATCH (first)-[:BENCH_MEMBER_OF]->(:BenchClub)<-[:BENCH_MEMBER_OF]-(second:BenchStudent)
    WHERE second <> target AND NOT (second IN direct)
    WITH DISTINCT target, second
    MATCH (second)-[:BENCH_MEMBER_OF]->(candidate:BenchClub)
    WHERE NOT (target)-[:BENCH_MEMBER_OF]->(candidate)
    RETURN candidate.id AS club_id, count(*) AS score
    ORDER BY score DESC, club_id ASC
    LIMIT $top_k
"""


@dataclass(frozen=True)
class Fixture:
    students: int
    clubs: int
    edges: tuple[tuple[int, int], ...]


def make_fixture(students, clubs, memberships, seed):
    if students < 3 or clubs < memberships + 2 or memberships < 1:
        raise ValueError("use at least 3 students and memberships + 2 clubs")
    rnd = random.Random(seed)
    # Student 1 has no clubs. Student 2 has one club without any peers.
    # Students from 3 onward draw from clubs 2..(clubs-1), leaving the last one empty.
    edges = [(2, 1)]
    population = list(range(2, clubs))
    for student in range(3, students + 1):
        chosen = sorted(rnd.sample(population, memberships))
        edges.extend((student, club) for club in chosen)
    return Fixture(students, clubs, tuple(edges))


def oracle(fixture):
    """Independent set-based implementation, not reliant on either database."""
    clubs_by_student = defaultdict(set)
    students_by_club = defaultdict(set)
    for student, club in fixture.edges:
        clubs_by_student[student].add(club)
        students_by_club[club].add(student)

    def recommend(student, top_k, peer_depth=1):
        own = clubs_by_student.get(student, set())
        peers = {peer for club in own for peer in students_by_club[club] if peer != student}
        if peer_depth == 2:
            peers = (
                {second for first in peers for bridge in clubs_by_student[first]
                 for second in students_by_club[bridge]}
                - peers - {student}
            )
        score = Counter(club for peer in peers for club in clubs_by_student[peer] - own)
        return sorted(score.items(), key=lambda row: (-row[1], row[0]))[:top_k]

    return recommend


def seed_postgres(conn, fixture):
    conn.execute("SET statement_timeout = '60s'")
    conn.execute("CREATE TEMP TABLE bench_students (student_id bigint PRIMARY KEY)")
    conn.execute("CREATE TEMP TABLE bench_clubs (club_id bigint PRIMARY KEY)")
    conn.execute("""
        CREATE TEMP TABLE bench_memberships (
            student_id bigint NOT NULL REFERENCES bench_students,
            club_id bigint NOT NULL REFERENCES bench_clubs,
            PRIMARY KEY (student_id, club_id)
        )
    """)
    conn.execute("INSERT INTO bench_students SELECT generate_series(1, %s)", (fixture.students,))
    conn.execute("INSERT INTO bench_clubs SELECT generate_series(1, %s)", (fixture.clubs,))
    with conn.cursor().copy("COPY bench_memberships (student_id, club_id) FROM STDIN") as copy:
        for edge in fixture.edges:
            copy.write_row(edge)
    conn.execute("CREATE INDEX bench_membership_club_student ON bench_memberships (club_id, student_id)")
    # Analyze after seeding. TEMP tables are private to the benchmark connection.
    conn.execute("ANALYZE bench_memberships")
    conn.execute("SET statement_timeout = '8s'")


def seed_neo4j(session, fixture, run_id, Query):
    session.run("""
        CREATE CONSTRAINT campus_bench_student IF NOT EXISTS
        FOR (n:BenchStudent) REQUIRE (n.run_id, n.id) IS UNIQUE
    """).consume()
    session.run("""
        CREATE CONSTRAINT campus_bench_club IF NOT EXISTS
        FOR (n:BenchClub) REQUIRE (n.run_id, n.id) IS UNIQUE
    """).consume()
    session.run("CALL db.awaitIndexes(30)").consume()
    session.run(Query("""
        UNWIND range(1, $nodes) AS id
        CREATE (:BenchStudent {run_id: $run_id, id: id})
    """, timeout=45), run_id=run_id, nodes=fixture.students).consume()
    session.run(Query("""
        UNWIND range(1, $nodes) AS id
        CREATE (:BenchClub {run_id: $run_id, id: id})
    """, timeout=45), run_id=run_id, nodes=fixture.clubs).consume()
    for start in range(0, len(fixture.edges), 1500):
        session.run(Query("""
            UNWIND $edges AS edge
            MATCH (s:BenchStudent {run_id: $run_id, id: edge[0]})
            MATCH (c:BenchClub {run_id: $run_id, id: edge[1]})
            CREATE (s)-[:BENCH_MEMBER_OF]->(c)
        """, timeout=45), run_id=run_id, edges=fixture.edges[start:start + 1500]).consume()


def compare(args, fixture):
    import psycopg
    from neo4j import GraphDatabase, Query

    run_id = uuid4().hex
    expected = oracle(fixture)
    sql, cypher = (SQL_TWO_LAYERS, CYPHER_TWO_LAYERS) if args.peer_depth == 2 else (SQL, CYPHER)
    rnd = random.Random(args.seed + 1)
    students = [rnd.randint(3, args.students) for _ in range(args.samples)]
    correctness_students = [1, 2, args.students + 1, *dict.fromkeys(students)]
    with (
        psycopg.connect(host="127.0.0.1", port=args.pg_port, dbname=FIXTURE_DATABASE,
                        user=FIXTURE_DATABASE, password=FIXTURE_PASSWORD, autocommit=True,
                        connect_timeout=5) as conn,
        GraphDatabase.driver(f"bolt://127.0.0.1:{args.neo4j_port}", auth=("neo4j", FIXTURE_PASSWORD),
                             connection_timeout=5, connection_acquisition_timeout=5) as driver,
        driver.session(database="neo4j") as session,
    ):
        pg_version = conn.execute("SHOW server_version").fetchone()[0]
        neo_version = session.run("CALL dbms.components() YIELD versions RETURN versions[0] AS version").single()["version"]
        print(f"PostgreSQL {pg_version}; Neo4j {neo_version}")
        seed_postgres(conn, fixture)
        try:
            seed_neo4j(session, fixture, run_id, Query)

            def postgres(student):
                return conn.execute(sql, {"student_id": student, "top_k": args.top_k}).fetchall()

            def neo4j(student):
                return [
                    (row["club_id"], row["score"])
                    for row in session.run(Query(cypher, timeout=8), run_id=run_id,
                                           student_id=student, top_k=args.top_k)
                ]

            for student in correctness_students:
                wanted = expected(student, args.top_k, args.peer_depth)
                pg, graph = postgres(student), neo4j(student)
                if pg != wanted or graph != wanted:
                    raise RuntimeError(f"Result mismatch for synthetic student {student}: "
                                       f"oracle={wanted}, PostgreSQL={pg}, Neo4j={graph}")
            print(f"Parity passed on {len(correctness_students)} synthetic students against independent oracle.")
            if args.check_only:
                return

            timings = {"PostgreSQL": [], "Neo4j": []}
            for offset, student in enumerate(students):
                pairs = [("PostgreSQL", postgres), ("Neo4j", neo4j)]
                if offset % 2:
                    pairs.reverse()
                for name, query in pairs:
                    start = perf_counter()
                    values = query(student)
                    timings[name].append((perf_counter() - start) * 1000)
                    if values != expected(student, args.top_k, args.peer_depth):
                        raise RuntimeError("Result changed during the timed run; discard all timings.")
            print("Warm single-client round trips (query + transfer + decoding); not an app throughput test.")
            for name, values in timings.items():
                p95 = sorted(values)[math.ceil(len(values) * 0.95) - 1]
                print(f"{name}: n={len(values)}, p50={median(values):.2f} ms, p95={p95:.2f} ms")
        finally:
            # Remove only this run's random, synthetic fixture. Dedicated indexes stay.
            session.run(Query("""
                MATCH (n {run_id: $run_id})
                WHERE n:BenchStudent OR n:BenchClub
                CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 1000 ROWS
            """, timeout=60), run_id=run_id).consume()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--students", type=int, default=2000)
    parser.add_argument("--clubs", type=int, default=250)
    parser.add_argument("--memberships", type=int, default=8, help="per connected synthetic student")
    parser.add_argument("--samples", type=int, default=80)
    parser.add_argument("--top-k", type=int, default=10)
    parser.add_argument("--peer-depth", type=int, choices=[1, 2], default=1,
                        help="recommend from exact direct peers (1) or exact peers-of-peers (2)")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--pg-port", type=int, default=15432)
    parser.add_argument("--neo4j-port", type=int, default=17687)
    parser.add_argument("--check-only", action="store_true", help="check query equivalence without timing")
    args = parser.parse_args()
    if not (3 <= args.students <= 50_000 and 3 <= args.clubs <= 10_000
            and 1 <= args.memberships <= min(30, args.clubs - 2)
            and 1 <= args.samples <= 400 and 1 <= args.top_k <= 50
            and 1 <= args.pg_port <= 65535 and 1 <= args.neo4j_port <= 65535):
        parser.error("unsupported fixture size, sample count, result limit, or port (see README)")
    fixture = make_fixture(args.students, args.clubs, args.memberships, args.seed)
    print(f"Synthetic fixture: {fixture.students} students, {fixture.clubs} clubs, "
          f"{len(fixture.edges)} memberships; seed={args.seed}, top-k={args.top_k}, peer-depth={args.peer_depth}")
    compare(args, fixture)


if __name__ == "__main__":
    main()

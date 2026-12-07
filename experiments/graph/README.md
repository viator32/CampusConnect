# CampusConnect recommendation storage experiment

This is an opt-in comparison, **not an application database migration**. Neither
the production Compose stack, the app schema, nor the application API changes.
The only data accepted by this experiment is generated locally by its fixture
builder. Use fresh, disposable databases; never run it against an application
deployment or import students' actual records.

## Questions

Starting at student A, traverse to a joined club, to its other members, then to
clubs those peers belong to. Exclude clubs A already belongs to. One peer gives
a candidate club at most one vote, regardless of how many clubs the peer shares
with A. Rank by votes descending and synthetic club ID ascending. Users who
have no eligible peer get no results. This is the default **3-edge** traversal
(`--peer-depth 1`). The **5-edge** traversal (`--peer-depth 2`) considers
peers of those peers, excluding the target and any direct peer. Each distinct
eligible second-layer peer contributes one vote per candidate club; existing
clubs and tie-breaking are handled the same way. Both engines use identical
memberships, score, ordering and top-k, and results must match an independent
Python oracle.

| Engine | Model and lookup |
| --- | --- |
| Neo4j Community | BenchStudent → BENCH_MEMBER_OF → BenchClub; unique indexed (run_id, id) for both node types |
| PostgreSQL | Three normalized temporary tables; memberships indexed in both (student_id, club_id) and (club_id, student_id) directions, statistics refreshed after import |

## Run locally

Requires Docker Compose v2 and Python 3.10+; run these commands from
`experiments/graph`. Default fixture credentials are disposable, and ports are
bound to loopback only. No package or credentials are needed for fixture tests.

```sh
python3 -m unittest -v
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
docker compose up -d --wait
python benchmark.py --check-only --students 300 --clubs 80 --samples 20
python benchmark.py
# Second-layer traversal is much denser: start with a small fixture.
python benchmark.py --peer-depth 2 --students 300 --clubs 80 --samples 20
docker compose down -v
```

`down -v` removes the disposable volumes for this experiment's explicit
Compose project only. The optional `--pg-port` and `--neo4j-port` flags support
independently started **dedicated local** test engines. The PostgreSQL user and
database must both be `campus_graph_bench`; use user `neo4j` and database
`neo4j` for Neo4j. The fixture password for both is `local-campus-bench`.
PostgreSQL tables disappear when the client disconnects. Neo4j deletes the
current synthetic run's nodes and edges, retaining its two experiment
constraints; deleting the experiment volumes also resets data after interrupts.

Useful knobs: `--students` (3–50,000), `--clubs` (3–10,000), `--memberships`
(1–30, and at least two fewer than clubs), `--samples` (1–400),
`--top-k` (1–50), `--seed` (defaults to 42). Start small on a low-memory host.
The default is 2,000 students, 250 clubs, eight memberships per connected
student, 80 samples, and ten results. Data uses uniform random memberships,
so it does not model real sparse or highly popular clubs, tenancy, or a changing
campus roster. Special cases include a disconnected student, a student without
peers, an unknown ID and an empty club.

## Interpret results

The experiment aborts before reporting latency if the engines disagree with the
oracle. It uses warm connections, alternates query order and reports median
and nearest-rank p95 of client-observed round trips; those include driver
serialization and decoding. Loading, startup and validation are not timed.
Compose caps both services at one CPU and 1 GiB, but engine-specific defaults
are different. Cold startup, concurrent load, recovery, update/projection cost
and realistic skew are not covered. Record exact versions, fixture/seed and
machine limits, run several repetitions with production-like synthetic
distributions, and inspect query plans before any decision. Do not extrapolate a
win here to all features or to a different workload.

## Production decision

Keep PostgreSQL authoritative for accounts, roles, invitation redemption, RSVP
capacity and other writes that need database constraints and transactions.
Try the indexed SQL path first for recommendations. A future graph read model
is justified only if representative benchmarks show a material improvement for
needed traversals and the benefit outweighs operating a second store.

If that point is reached: publish only required pseudonymous membership
changes through an outbox, partition by campus, apply changes idempotently,
handle deletions, and make the projection rebuildable from PostgreSQL. Recheck
eligibility and visibility against PostgreSQL before showing a recommendation.
Use a bounded graph request timeout and fall back to SQL or omit recommendations
when the graph is stale/unavailable. No synchronous dual writes or authorization
decisions from the graph. Those production features are not part of this test.

Primary references: [Neo4j supported versions](https://neo4j.com/current-neo4j-versions/),
[Neo4j uniqueness constraints and indexes](https://neo4j.com/docs/cypher-manual/5/constraints/managing-constraints/),
[PostgreSQL multicolumn indexes](https://www.postgresql.org/docs/15/indexes-multicolumn.html).

See [the recorded local results](RESULTS.md) for all four measured scenarios.

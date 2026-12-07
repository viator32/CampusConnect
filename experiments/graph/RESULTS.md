# Local engine comparison — 2026-12-07

PostgreSQL 15.20 and Neo4j Community 5.26.34 ran on the same local Linux
cloud computer via loopback, as separate native processes. PostgreSQL used
256 MiB shared buffers and 16 MiB work memory; Neo4j used a 512 MiB fixed
heap and a 256 MiB page cache. These runs did not use the Docker CPU/memory
limits in compose.yml. The same client sent indexed queries to both engines
in alternating order, with warmed connections. The sampled results matched
the independent Python oracle on all four runs (including disconnected,
unknown and no-neighbor edge cases).

Times are end-to-end single-client query round trips in milliseconds.
p95 describes the slow end of the measurements; it is not overall app latency.

| Path | Students | Clubs | Memberships | Timed samples per engine | PostgreSQL p50 / p95 | Neo4j p50 / p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 edges | 2,000 | 250 | 15,985 | 80 | 2.75 / 3.47 | 9.75 / 13.69 |
| 3 edges | 10,000 | 800 | 79,985 | 80 | 5.52 / 6.62 | 15.20 / 22.65 |
| 5 edges | 300 | 80 | 2,385 | 40 | 3.62 / 4.03 | 14.49 / 15.72 |
| 5 edges | 2,000 | 250 | 15,985 | 40 | 26.93 / 32.09 | 76.04 / 87.46 |

Seed 42; eight memberships per connected synthetic student; top ten results.
`--peer-depth 1` is the three-edge path and `--peer-depth 2` is the five-edge
path. Set `--students`, `--clubs` and `--samples` to the table values to
repeat a row. These are one measurement per scenario on uniform synthetic
data, not measurements of cold start, throughput, concurrent production
traffic, disk use or projection lag. Both Docker image tags were resolved
and the Compose configuration was validated; the timing did not run in Docker.

**Decision:** PostgreSQL had a lower p95 in every tested scenario, by about
2.7–4×. Keep PostgreSQL for CampusConnect's working application. Try the
indexed SQL recommendation in staging before adding a second data store.
Revisit Neo4j if a future feature needs deeper or variable-length traversals
and benchmarks with realistic skew and concurrency show a meaningful gain.

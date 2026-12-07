#!/usr/bin/env bash
# Run only on the installation host, with the intended Compose project selected.
set -euo pipefail
[[ $# == 3 ]] || { echo 'Usage: deploy-release.sh RUNTIME_ENV IMAGES_ENV EXPECTED_CAMPUS_LABEL' >&2; exit 2; }
env_file=$1
manifest=$2
label=$3
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
[[ -r "$env_file" && -r "$manifest" && -n "$label" ]]
"$root/scripts/verify-release-manifest.sh" "$manifest"

# Do not let exported shell variables override the verified manifest.
unset CAMPUS_POSTGRES_IMAGE CAMPUS_MINIO_IMAGE CAMPUS_BACKEND_IMAGE CAMPUS_WEB_IMAGE
compose=(docker compose --env-file "$env_file" --env-file "$manifest" -f "$root/compose.production.yml" -f "$root/compose.release.yml")
umask 077
rendered=$(mktemp)
trap 'rm -f -- "$rendered"' EXIT
"${compose[@]}" config --format json >"$rendered"
port=$(python3 - "$rendered" "$manifest" <<'PY'
import json
import sys
from pathlib import Path

services = json.loads(Path(sys.argv[1]).read_text())["services"]
refs = dict(line.split("=", 1) for line in Path(sys.argv[2]).read_text().splitlines())
for name in ("postgres", "minio", "backend", "web"):
    svc = services[name]
    if svc.get("build") or svc["image"] != refs[f"CAMPUS_{name.upper()}_IMAGE"]:
        raise SystemExit("Deployment service does not match the verified release.")
    if name != "web" and svc.get("ports"):
        raise SystemExit("An internal service unexpectedly exposes a port.")
ports = services["web"]["ports"]
if len(ports) != 1 or ports[0].get("host_ip") != "127.0.0.1" or ports[0].get("target") != 80:
    raise SystemExit("Web must bind to loopback only.")
port = int(ports[0]["published"])
if not 1 <= port <= 65535:
    raise SystemExit("Invalid web port.")
print(port)
PY
)
"${compose[@]}" pull
"${compose[@]}" up -d --no-build --pull never --wait --wait-timeout 180
"$root/scripts/check-release.sh" http "http://127.0.0.1:$port" "$label"

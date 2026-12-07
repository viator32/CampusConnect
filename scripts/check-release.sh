#!/bin/sh
# Read-only verification. This script never starts services or makes writes to an API.
set -eu

usage() {
  printf 'Usage: %s config ENV_FILE | http BASE_URL EXPECTED_CAMPUS_LABEL\n' "$0" >&2
  exit 2
}

[ "$#" -ge 1 ] || usage
mode=$1
shift
root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)

case "$mode" in
  config)
    [ "$#" -eq 1 ] || usage
    [ -r "$1" ] || { printf 'Cannot read environment file: %s\n' "$1" >&2; exit 1; }
    temp=$(mktemp)
    trap 'rm -f "$temp"' EXIT
    trap 'exit 1' HUP INT TERM
    chmod 600 "$temp"
    # The rendered config contains secrets. Keep it in a private temp file only;
    # neither Docker Compose stdout nor environment values are printed.
    docker compose --env-file "$1" -f "$root/compose.production.yml" config --format json > "$temp"
    python3 - "$temp" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as rendered:
    services = json.load(rendered)["services"]

def require(condition, failure):
    if not condition:
        raise SystemExit(failure)

web_ports = services.get("web", {}).get("ports", [])
require(len(web_ports) == 1, "The web service must publish exactly one port.")
require(web_ports[0].get("host_ip") == "127.0.0.1" and web_ports[0].get("target") == 80,
        "Bind the web listener to host loopback only, targeting Nginx port 80.")
require(all(not service.get("ports") for key, service in services.items() if key != "web"),
        "Only the web service may publish a host port.")
backend = services.get("backend", {}).get("environment", {})
require(backend.get("MINIO_PUBLIC_URL") == "/media", "Media must be served from /media on the app origin.")
for key in ("AUTH_PEPPER", "DB_PASSWORD", "MINIO_SECRET_KEY"):
    require(bool(backend.get(key)), f"Required backend value missing: {key}")
print("Compose renders, publishes only loopback web, and uses same-origin media.")
PY
    ;;
  http)
    [ "$#" -eq 2 ] || usage
    base=${1%/}
    label=$2
    case "$base" in
      https://*|http://127.0.0.1:*|http://localhost:*) ;;
      *) printf 'Use an HTTPS origin or a loopback HTTP address with a port.\n' >&2; exit 2 ;;
    esac
    "$root/scripts/smoke-production.sh" "$base"
    temp=$(mktemp)
    trap 'rm -f "$temp"' EXIT
    trap 'exit 1' HUP INT TERM
    curl -fsS --max-time 10 "$base/api/campus-config" -o "$temp"
    python3 - "$temp" "$label" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as response:
    config = json.load(response)
if not isinstance(config, dict) or config.get("campusLabel") != sys.argv[2]:
    raise SystemExit("Campus configuration response has the wrong label.")
if not isinstance(config.get("emailDomains"), list) or not config["emailDomains"]:
    raise SystemExit("Campus configuration response is missing registration domains.")
print("Public campus configuration matches the expected campus label.")
PY
    ;;
  *) usage ;;
esac

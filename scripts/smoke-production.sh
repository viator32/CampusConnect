#!/bin/sh
set -eu

base=${1:-http://127.0.0.1:8080}
base=${base%/}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM

curl -fsS --max-time 10 "$base/healthz" | grep -q '^ok$'
curl -fsS --max-time 10 "$base/" -o "$tmp/root.html"
curl -fsS --max-time 10 "$base/clubs/smoke-path" -o "$tmp/deep.html"
cmp -s "$tmp/root.html" "$tmp/deep.html"

# An unknown API URL must be handled as an API response, not return SPA HTML.
status=$(curl -sS --max-time 10 -o "$tmp/api-body" -w '%{http_code}' \
  "$base/api/deployment-smoke-not-found")
case "$status" in
  401|403|404) ;;
  *) printf 'Unexpected API status: %s\n' "$status" >&2; exit 1 ;;
esac
if cmp -s "$tmp/root.html" "$tmp/api-body"; then
  printf 'The API returned the SPA. Check the proxy routes.\n' >&2
  exit 1
fi

printf 'Frontend, SPA deep link and API routing smoke checks passed.\n'

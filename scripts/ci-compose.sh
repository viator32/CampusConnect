#!/usr/bin/env bash
# For disposable GitHub runners only; never use against a production installation.
set -euo pipefail

mode=${1:-smoke}
case "$mode" in smoke|publish) ;; *) printf 'Use smoke or publish.\n' >&2; exit 2;; esac
: "${GITHUB_ACTIONS:?Run on a disposable GitHub Actions runner}"
: "${GITHUB_SHA:?Missing commit SHA}"
: "${COMPOSE_PROJECT_NAME:?Missing unique CI compose project}"
: "${CAMPUS_WEB_PORT:?Missing CI web port}"
[[ "$COMPOSE_PROJECT_NAME" == campus-ci-* && "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]]
if [[ "$mode" == publish ]]; then
  : "${GITHUB_REPOSITORY:?Missing repository}"
  [[ "${GITHUB_REPOSITORY,,}" == viator32/campusconnect ]]
fi

export CAMPUS_BUILD_REVISION="$GITHUB_SHA"
umask 077
scratch=$(mktemp -d)
env_file="$scratch/runtime.env"
local_manifest="$scratch/local-images.env"
c=(docker compose --env-file "$env_file" -f compose.production.yml)
release=(docker compose --env-file "$env_file" --env-file "$local_manifest" -f compose.production.yml -f compose.release.yml)
logged_in=false
cleanup() {
  local result=$?
  if [[ $result != 0 && -f "$env_file" ]]; then
    "${c[@]}" ps || true
    "${c[@]}" logs --tail=35 || true
  fi
  if [[ -s "$local_manifest" ]]; then "${release[@]}" down -v --remove-orphans || true; fi
  if [[ -f "$env_file" ]]; then "${c[@]}" down -v --remove-orphans || true; fi
  if [[ "$logged_in" == true ]]; then docker logout ghcr.io >/dev/null 2>&1 || true; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
for name in DB_PASSWORD MINIO_ROOT_PASSWORD AUTH_PEPPER; do
  value=$(openssl rand -hex 32)
  printf '::add-mask::%s\n' "$value"
  printf '%s=%s\n' "$name" "$value" >>"$env_file"
done
printf '%s\n' 'MINIO_ROOT_USER=campus-ci' 'CAMPUS_LABEL=CI-Campus' 'CAMPUS_EMAIL_DOMAINS=example.test' >>"$env_file"
./scripts/check-release.sh config "$env_file"
"${c[@]}" up -d --build --wait --wait-timeout 180
./scripts/check-release.sh http "http://127.0.0.1:$CAMPUS_WEB_PORT" CI-Campus

declare -A image_ids
for service in postgres minio backend web; do
  container=$("${c[@]}" ps --quiet "$service")
  image_ids[$service]=$(docker inspect --type container --format '{{.Image}}' "$container")
  [[ "${image_ids[$service]}" =~ ^sha256:[0-9a-f]{64}$ ]]
  ref="campus-ci-local/$service:$GITHUB_SHA"
  docker tag "${image_ids[$service]}" "$ref"
  printf 'CAMPUS_%s_IMAGE=%s\n' "${service^^}" "$ref" >>"$local_manifest"
done

# Recreate in deployment mode (no builds or pulls). This tests the same image
# bytes and the same Compose override an operator will use, against fresh data.
"${c[@]}" down -v --remove-orphans
"${release[@]}" up -d --no-build --pull never --wait --wait-timeout 180
for service in postgres minio backend web; do
  container=$("${release[@]}" ps --quiet "$service")
  [[ $(docker inspect --type container --format '{{.Image}}' "$container") == "${image_ids[$service]}" ]]
done
./scripts/check-release.sh http "http://127.0.0.1:$CAMPUS_WEB_PORT" CI-Campus

python3 ./scripts/smoke-event-notices.py "$env_file" "$local_manifest"
if [[ "$mode" == publish ]]; then
  : "${GHCR_TOKEN:?Missing workflow publication token}"
  : "${GITHUB_ACTOR:?Missing GitHub actor}"
  printf '%s' "$GHCR_TOKEN" | docker login ghcr.io --username "$GITHUB_ACTOR" --password-stdin
  logged_in=true
  unset GHCR_TOKEN

  mkdir -p dist-release
  draft="$scratch/campus-images.env"
  postgres_ref=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "${image_ids[postgres]}" |
    grep -m1 -E '^(docker.io/library/|library/)?postgres@sha256:[0-9a-f]{64}$')
  printf 'CAMPUS_POSTGRES_IMAGE=%s\n' "$postgres_ref" >"$draft"
  for service in minio backend web; do
    repository="ghcr.io/${GITHUB_REPOSITORY,,}-$service"
    ref="$repository:sha-$GITHUB_SHA"
    docker tag "${image_ids[$service]}" "$ref"
    docker push "$ref"
    digest=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$ref" |
      awk -v prefix="$repository@" 'index($0, prefix)==1 {print; exit}')
    [[ "${digest#"$repository"@}" =~ ^sha256:[0-9a-f]{64}$ && "$digest" == "$repository@"* ]]
    printf 'CAMPUS_%s_IMAGE=%s\n' "${service^^}" "$digest" >>"$draft"
  done
  printf '%s\n' "$GITHUB_SHA" >dist-release/commit.txt
  cp -- "$draft" dist-release/campus-images.env
  ./scripts/verify-release-manifest.sh dist-release/campus-images.env
fi

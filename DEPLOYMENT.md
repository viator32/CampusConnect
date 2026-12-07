# Deploy CampusConnect on a single server

This setup builds React and Quarkus from the source checkout. It runs PostgreSQL,
MinIO, the API and Nginx with Docker Compose; only the web listener is published,
on the host loopback interface. The browser uses one origin for the app, API and
media. The MinIO image is built from Alpine's signed v3.23 packages, not
from the retired public MinIO container registry. These instructions do not
publish or deploy anything by themselves.

## Run on a Docker host

Use a Linux host with Docker Engine, the Docker Compose v2 plugin, `openssl` and
`curl`. Run the following from the root of your checkout. The command creates a
secret file once and stops instead of overwriting it on a later deploy.

```sh
(
  set -eu
  umask 077
  set -C
  {
    printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
    printf 'MINIO_ROOT_USER=campus_%s\n' "$(openssl rand -hex 8)"
    printf 'MINIO_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 32)"
    printf 'AUTH_PEPPER=%s\n' "$(openssl rand -hex 32)"
    printf 'CAMPUS_WEB_PORT=8080\n'
  } > .env.production
)
```

Set `CAMPUS_WEB_PORT` to an unused loopback port if 8080 is occupied. Then run:

```sh
docker compose --env-file .env.production -f compose.production.yml config --quiet
docker compose --env-file .env.production -f compose.production.yml up -d --build --wait --wait-timeout 180
./scripts/smoke-production.sh http://127.0.0.1:8080
```

Use the published port in the smoke check if you changed it. Image builds
download dependencies on the first run; the health timeout starts after the build.
Inspect failures with `docker compose --env-file .env.production -f compose.production.yml logs --tail=100`.
The smoke test checks the frontend, a direct browser link and API routing; it
does not create accounts or check a live RSVP or image upload.

For a real domain, add a TLS-terminating reverse proxy on the same host. For
example, a host-installed Caddy can serve this site with:

```caddyfile
campus.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Point DNS at the server, allow ports 80/443 at the firewall, substitute the
actual hostname, and rerun the smoke check against your HTTPS URL. Do not
change database, backend or MinIO services to publish their own ports. When
testing remotely before configuring HTTPS, use SSH port forwarding rather than
opening the web listener to the internet over plain HTTP.

## Operation

- Keep `.env.production` private and backed up. Preserve the existing
  `AUTH_PEPPER` when upgrading an existing deployment. New accounts and changed
  passwords use the newer hash format immediately. Legacy hashes migrate on the
  first successful sign-in; no schema migration is required.
- Before first deploying this release with existing users, back up PostgreSQL
  and test your recovery plan on an isolated standby database. Earlier releases
  cannot verify upgraded hashes. Reverting the image alone would lock out those
  accounts; restoring an earlier database snapshot can also discard newer data.
- Before opening signup or sign-in to the public internet, add and verify rate
  limits on authentication traffic.
- This is a new, separate Compose stack, not a migration from the development
  stack. Back up PostgreSQL and the MinIO data volume before updating. Use the
  same volume names on upgrade; do not use `down -v` unless intentionally
  deleting all data. Validate Flyway migrations against a staging backup before
  switching production; redeploying an older image does not undo a migration.
- Objects uploaded as avatars and post images follow the current public media
  model and are readable via their URLs. Do not store confidential documents in
  those buckets. Private media will need a separate authenticated delivery path.
- Review dependencies, admin access, backups and data visibility before
  admitting real students. This is a single-host starting point, not a
  high-availability or multi-tenant deployment.

## Customize the campus

CampusConnect runs one university per deployment. The backend is the source of
truth for both registration and the frontend's public display settings. Leaving
the variables unset preserves the THWS defaults.

| Variable | Default | Purpose |
| --- | --- | --- |
| `CAMPUS_PLATFORM_NAME` | `CampusConnect` | App name and document title |
| `CAMPUS_UNIVERSITY_NAME` | `Technische Hochschule Würzburg-Schweinfurt` | Full university name in app and sign-in screens |
| `CAMPUS_LABEL` | `THWS` | Short label for compact mobile branding |
| `CAMPUS_EMAIL_DOMAINS` | `study.thws.de` | Comma-separated institutional DNS domains, matched exactly; use ASCII/punycode for international domains |
| `CAMPUS_PRIMARY_COLOR` | `#EA580C` | Six-digit hexadecimal brand accent |

Example for a fictional institution (replace the reserved `.example` domains
with the actual institutional mail domains before taking registrations):

```dotenv
CAMPUS_PLATFORM_NAME='Northbridge Connect'
CAMPUS_UNIVERSITY_NAME='Northbridge University'
CAMPUS_LABEL='Northbridge'
CAMPUS_EMAIL_DOMAINS=students.northbridge.example,staff.northbridge.example
CAMPUS_PRIMARY_COLOR='#2563EB'
```

Set these in `.env.production`, then recreate the backend. No frontend rebuild
is needed for subsequent changes to these options.

```sh
docker compose --env-file .env.production -f compose.production.yml up -d --force-recreate backend
```

Public `GET /api/campus-config` exposes only these display and signup values.
They are not secrets. Domain restrictions do **not** prove someone controls a
mailbox, and changing the allowlist does not revoke existing accounts or tokens.
Configure real email verification or institutional SSO before relying on student
membership for a restricted public launch.

For a second university on the same host, use a separate Compose project
(`-p northbridge`), environment file, web port, database/storage volumes and
credentials. Do not share stores between universities. This is separate
deployments, not multi-tenant isolation inside one running application.

## CI and release images

**CampusConnect CI** runs on pushes and pull requests targeting `main` or
`victor/campus-next`: Java 21 tests, TypeScript checking, a production web
build, and an isolated Compose boot. It also recreates the stack from the
exact same local images with builds and pulls disabled, checks health and
the shared origin again, and deletes the temporary data volumes. Test
passwords are generated per run. It does not have package write access.

**CampusConnect Container Release** is opt-in. A maintainer can push a
`campus-vX.Y.Z` release tag from either approved branch and this workflow
will verify the source ancestry and tests before pushing the exact three
smoke-tested application images to GHCR (Linux amd64). For example:

```sh
git fetch origin victor/campus-next
git tag campus-v0.1.0 FETCH_HEAD
git push origin refs/tags/campus-v0.1.0
```

Only push the tag after reviewing the tracked code and green CI. No mutable
`latest` is published. Download `campus-release-amd64` from the successful
workflow run. It contains `commit.txt` and `campus-images.env`, which pins
PostgreSQL plus the three published images by digest. Keep a copy with your
deployment records: workflow artifacts have limited retention.
`workflow_dispatch` is also available once this workflow exists on the default
branch. Packages have separate visibility and access controls from the source
repository; check GHCR access before deploying. An existing unlinked package
must grant this repository Actions write access. For private images, give an
operator access and authenticate the host with a scoped package-read
credential; never put the credential in either dotenv file.

On an **amd64 staging host** with Docker Compose 2.24.4+ and Python 3, use a
checkout matching `commit.txt`, a protected runtime configuration, a separate
Compose project and a free loopback port. Set up HTTPS separately if students
need access. Review backups and migrations first:

```sh
COMPOSE_PROJECT_NAME=campus-staging CAMPUS_WEB_PORT=18090 \
  ./scripts/deploy-release.sh .env.staging campus-images.env THWS
```

The example assumes the staging campus label is `THWS`. This command
validates references, pulls and starts without builds, then verifies HTTP; it
does not remove volumes. Store the last known release manifests and plan
database recovery before upgrading. An older image pair is not an automatic
rollback after Flyway changes the database. No GitHub workflow deploys to a
real host automatically; a target server, secrets, backups and approval
policy would need to be configured separately.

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

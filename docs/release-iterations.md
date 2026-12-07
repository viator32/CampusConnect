# CampusConnect release gates

This is a handoff for a private staging pilot, not a deployment record. Check off
an item only when there is evidence for this exact revision and target host.
Test with disposable accounts and fictional participants. Do not copy real
student data into a test environment.

| Iteration | Goal | Gate and status |
|---|---|---|
| 1. Stabilize the app | Reliable sign-in routing, joining/leaving events and catalog pagination | Verify frontend type check/build, backend tests and the mobile flow on the candidate revision. Run full stack smoke on staging. |
| 2. Package and configure a campus | One origin for UI/API/media, production containers, campus settings without rebuilding the frontend | The release checker covers rendered port exposure, SPA/API routing and expected campus branding. Docker end-to-end startup and HTTPS must be checked on the actual staging host. |
| 3. Prepare for a private invite-only pilot | Club officer publishes a shareable event and a student can opt in; keep private activity separated from public pages | Exercise the feature as a student and as a separate organizer with synthetic accounts. Verify approval/bootstrap and safe attendee access before allowing real signups. |
| 4. Validate demand | Start with one campus, not an open-ended university rollout | After staging approval and permission for outreach, test with three clubs. As a starting target, two should independently publish a second event. |
| 5. Expand safely | Repeat the pilot with a second university | Use separate Compose projects, ports, credentials and persistent stores. Shared multi-tenant infrastructure, central SSO and data migration remain a separate project. |

## Current candidate: invite-only campus pilot

| Slice | Implemented and checked on disposable data | Next gate |
|---|---|---|
| Student discovery | Public weekly list and shareable event card; private by default; sign-in returns to the event; only the signed-in student's own RSVP or waitlist state is returned. | Measure completion on phones with three THWS clubs after authorization. Add structured event language, calendar export and a configurable campus time zone when validated. |
| Club operations | Duplicate an event privately without carrying over attendees, set a capacity, place attendees on a FIFO waitlist, promote after withdrawal, and record a club leadership handover. Confirmed attendees receive in-app notices for genuine rescheduling or cancellation. | Verify visibility changes with existing attendees, and decide whether waitlist promotions need opt-in delivery outside the app. |
| Pilot identity | Expiring single-use invitation and per-instance login/signup throttling. | Deliver test invites only through an agreed trusted channel; add mailbox verification and shared rate limits before open, multi-instance signup. |
| Platform moderation | Immutable account-ID allowlist, reports on club posts/threads, bounded preview, recorded decisions. | Confirm moderator ownership/retention, then add a separate reviewed takedown and appeals workflow if needed. |
| Release | Frontend type/build, 58 backend tests, and an integrated check against local PostgreSQL 15 + Quarkus with real migrations and synthetic accounts. | Run the exact production Docker Compose and HTTPS setup independently before enabling real student data or outreach. |

## Staging checklist

1. Read [deployment instructions](../DEPLOYMENT.md). Use a staging-only
   `.env.production` and generated credentials, and keep the file private and
   out of Git. Preserve an existing pepper when intentionally reusing an existing
   database. Separate staging and production resources.
2. On the host, run the read-only preflight (requires Docker Compose v2 and
   Python 3; only the HTTP mode also requires curl):

   ```sh
   ./scripts/check-release.sh config .env.production
   ```

3. After separately authorizing and starting the staging instance on a Docker
   host, check the loopback origin before pointing a hostname at it:

   ```sh
   ./scripts/check-release.sh http http://127.0.0.1:8080 THWS
   ```

   Use the configured web port and campus label. Confirm that API paths do not
   fall through to the SPA, and that only the Nginx web port is bound locally.
4. In a mobile-sized browser, verify the campus name, signup policy and a
   club/event link; then sign in and confirm that the original destination is
   restored. As a synthetic organizer, publish one placeholder event. As a
   different synthetic student, join, refresh, leave and refresh again. Test
   that a canceled event does not accept a new signup. For public event links,
   check the signed-out experience and confirm no private contact details or
   roster are displayed.
5. Confirm the restore plan on staging. Keep copies of PostgreSQL and media
   backups and document who may administer the platform. Keep platform admin
   selection unset by default; only set the optional
   `CLUBHUB_PLATFORM_ADMIN_USER_IDS` for explicitly authorized accounts.
6. Before accepting real users, verify the public TLS origin and authentication
   rate limits, rerun the HTTP check against HTTPS without disabling certificate
   validation, decide retention/deletion rules, and obtain the pilot owner's
   go-ahead. If any gate fails, keep signup closed and fix it before reopening.

No host, domain, paid resource or deployment is created by the script.

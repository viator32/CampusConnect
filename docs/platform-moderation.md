# Platform moderation

The authenticated moderation workspace uses a platform role separate from club roles.
Only deployment operators can grant it. Set `CLUBHUB_PLATFORM_ADMIN_USER_IDS` to a
comma-separated list of pre-verified, existing account UUIDs; an unset value
grants no platform roles, and invalid configuration fails closed. With Docker,
ensure the actual backend container environment receives the variable, not just
the Compose host environment. Restart the backend after changes. Never use an
email address or trust a client-supplied role. An account holder's own UUID is
available in their authenticated `GET /api/users/me` response; operators must
verify that the account is the intended person before configuring it.

Club members can submit reports on that club's posts/threads; repeat reports on
the same item by the same person are idempotent. Platform administrators see the
oldest 50 pending reports and the 50 newest decisions. Opening a report fetches
only a bounded excerpt of the targeted text, not the reporter identity or an
attendee/author profile. Recording a final decision writes an operator account
UUID, decision, mandatory reason and timestamp. Decisions close the report; they
do not modify or take down content. Journal entries have no update/delete path
in the application; database operators can still alter database data.

MVP limits: there is no suspension, appeal, moderation analytics, notification
or report removal UI. Keep database access tightly scoped and define retention,
privileged-access review, backup, and abuse limits before a public rollout.

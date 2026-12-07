# Invite-only pilot accounts
New registration is closed until an operator creates an invitation for a
specific address. Existing accounts can continue signing in. The application
does not send mail, and possession of a code does not independently verify
mailbox ownership. The operator should deliver the code only to the intended
participant through a trusted channel, ideally their institutional mailbox.
Never include the code in URLs, public documentation, logs or support tickets.

In a private operator terminal, generate a unique code of 32 cryptographically
random bytes and calculate its SHA-256 digest (lowercase hexadecimal). For
example, using OpenSSL:
```sh
code=$(openssl rand -hex 32)
hash=$(printf '%s' "$code" | openssl dgst -sha256 -r | cut -d ' ' -f 1)
```
In an authenticated administrator PostgreSQL session, add the digest and
recipient address. Do not enter the raw code in PostgreSQL. Re-enter values
through the prompts; the email domain must be lowercase, and the local part
must match the invitation and signup exactly.

```sql
\prompt 'Institutional email: ' pilot_email
\prompt 'Hex SHA-256 digest (not the code): ' pilot_hash
INSERT INTO signup_invitations (token_hash, email, expires_at)
VALUES (:'pilot_hash', :'pilot_email', CURRENT_TIMESTAMP + INTERVAL '2 days');
```

Send the code privately to the intended participant and clear it from your
terminal/session. Registration requires an allowed institutional address, a
15-character passphrase, and the matching unused unexpired code. A claimed
invitation is consumed in the same transaction that creates the account.
To revoke an unused invitation, remove its database row using its digest.
Periodically remove expired/consumed invitations according to the pilot's
retention requirements. No real invitations are created by sample commands
unless an operator explicitly runs them on their database.

## Rate limiting scope

Login and registration have separate per-account and global one-minute budgets
and share a bounded password-work concurrency limit. Excess requests return
HTTP 429 and Retry-After. Accounting is in memory, per API instance, and resets
at process restart; no forwarded headers are trusted. Per-account limits use
a case-insensitive key without changing login identity. These limits are
appropriate as a pilot backstop, not a distributed limiter. Add shared edge
and distributed quotas before opening multiple replicas or relying on this
control against Internet traffic. Existing self-service password change and
token refresh are not covered by this particular limiter.

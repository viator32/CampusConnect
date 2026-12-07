CREATE TABLE signup_invitations (
    token_hash   CHAR(64) PRIMARY KEY,
    email        VARCHAR(254) NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   TIMESTAMPTZ NOT NULL,
    consumed_at  TIMESTAMPTZ,
    CHECK (expires_at > created_at AND expires_at <= created_at + INTERVAL '7 days')
);

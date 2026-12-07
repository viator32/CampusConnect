CREATE TABLE event_notice (
    id UUID PRIMARY KEY,
    recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id UUID NOT NULL,
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('RESCHEDULED', 'CANCELLED')),
    event_title TEXT NOT NULL,
    event_date DATE,
    event_time TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMPTZ
);

CREATE INDEX event_notice_inbox_idx
    ON event_notice (recipient_id, created_at DESC, id DESC);

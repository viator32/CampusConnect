ALTER TABLE event_notice ADD COLUMN event_location TEXT;
ALTER TABLE event_notice DROP CONSTRAINT event_notice_kind_check;
ALTER TABLE event_notice ADD CONSTRAINT event_notice_kind_check
    CHECK (kind IN ('RESCHEDULED', 'CANCELLED', 'LOCATION_CHANGED'));

CREATE INDEX event_notice_unread_recipient_idx ON event_notice (recipient_id) WHERE read_at IS NULL;

ALTER TABLE event ADD COLUMN visibility VARCHAR(16) NOT NULL DEFAULT 'PRIVATE';
ALTER TABLE event ADD CONSTRAINT event_visibility_allowed CHECK (visibility IN ('PRIVATE', 'PUBLIC'));

CREATE INDEX idx_event_public_upcoming ON event (visibility, status, date, time, id);

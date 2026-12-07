-- Membership IDs (not user names or email) remain as records of the historical change.
CREATE TABLE club_leadership_handover (
    id UUID PRIMARY KEY,
    club_id UUID NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    from_member_id UUID NOT NULL,
    to_member_id UUID NOT NULL,
    former_admin_new_role VARCHAR(16) NOT NULL CHECK (former_admin_new_role IN ('MEMBER', 'MODERATOR')),
    recipient_previous_role VARCHAR(16) NOT NULL CHECK (recipient_previous_role IN ('MEMBER', 'MODERATOR', 'ADMIN')),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (from_member_id <> to_member_id)
);

CREATE INDEX club_leadership_handover_club_time_idx ON club_leadership_handover(club_id, occurred_at DESC);

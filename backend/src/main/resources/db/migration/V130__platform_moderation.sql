CREATE TABLE platform_report (
    id UUID PRIMARY KEY,
    reporter_id UUID NOT NULL,
    target_type VARCHAR(16) NOT NULL CHECK (target_type IN ('POST', 'THREAD')),
    target_id UUID NOT NULL,
    club_id UUID NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (reporter_id, target_type, target_id)
);
CREATE INDEX idx_platform_report_recent ON platform_report (created_at DESC, id DESC);

CREATE TABLE platform_moderation_action (
    report_id UUID PRIMARY KEY REFERENCES platform_report (id),
    actor_id UUID NOT NULL,
    decision VARCHAR(16) NOT NULL CHECK (decision IN ('RESOLVED', 'DISMISSED')),
    reason VARCHAR(1000) NOT NULL,
    acted_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_platform_moderation_recent ON platform_moderation_action (acted_at DESC, report_id DESC);

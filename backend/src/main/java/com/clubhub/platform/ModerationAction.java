package com.clubhub.platform;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "platform_moderation_action")
public class ModerationAction {
    @Id @Column(name = "report_id") UUID reportId;
    @Column(name = "actor_id") UUID actorId;
    String decision;
    String reason;
    @Column(name = "acted_at") Instant actedAt;
}

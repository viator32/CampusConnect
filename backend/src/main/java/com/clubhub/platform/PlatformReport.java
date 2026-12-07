package com.clubhub.platform;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "platform_report")
public class PlatformReport {
    @Id UUID id;
    @Column(name = "target_type") String targetType;
    @Column(name = "target_id") UUID targetId;
    @Column(name = "club_id") UUID clubId;
    String reason;
    @Column(name = "created_at") Instant createdAt;
}

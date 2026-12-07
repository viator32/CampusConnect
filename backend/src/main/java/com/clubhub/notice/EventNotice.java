package com.clubhub.notice;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "event_notice")
public class EventNotice {

    public enum Kind { RESCHEDULED, CANCELLED, LOCATION_CHANGED }

    @Id
    UUID id;
    @Column(name = "recipient_id", nullable = false)
    UUID recipientId;
    @Column(name = "event_id", nullable = false)
    UUID eventId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    Kind kind;
    @Column(name = "event_title", nullable = false)
    String eventTitle;
    @Column(name = "event_date")
    LocalDate eventDate;
    @Column(name = "event_time")
    String eventTime;
    @Column(name = "event_location")
    String eventLocation;
    @Column(name = "created_at", nullable = false)
    Instant createdAt;
    @Column(name = "read_at")
    Instant readAt;

    public record View(UUID id, Kind kind, String title, LocalDate date, String time,
                       Instant createdAt, boolean read, UUID eventId, UUID clubId,
                       Boolean publicEvent, String location) {}

    View toView(UUID visibleClubId, Boolean publicEvent) {
        if (publicEvent == null) {
            return new View(id, kind, "Your event registration", null, null, createdAt,
                    readAt != null, eventId, null, null, null);
        }
        return new View(id, kind, eventTitle, eventDate, eventTime, createdAt,
                readAt != null, eventId, visibleClubId, publicEvent, eventLocation);
    }
}

package com.clubhub.notice;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;

@ApplicationScoped
public class EventNoticeService {

    @Inject EntityManager em;

    @Transactional(Transactional.TxType.MANDATORY)
    public void enqueueChanges(Event event, EventStatus previousStatus, LocalDate previousDate,
                               String previousTime, String previousLocation, UUID actorId) {
        EventNotice.Kind kind = changeKind(previousStatus, previousDate, previousTime, previousLocation, event);
        if (kind == null) return;

        // Only confirmed or waitlisted recipients receive the snapshot, once per person.
        em.createNativeQuery("""
            INSERT INTO event_notice
                (id, recipient_id, event_id, kind, event_title, event_date, event_time, event_location)
            SELECT gen_random_uuid(), audience.user_id, :eventId, :kind, :title,
                   CAST(:eventDate AS date), CAST(:eventTime AS varchar), CAST(:eventLocation AS varchar)
            FROM (
                SELECT user_id FROM event_user WHERE event_id = :eventId
                UNION
                SELECT user_id FROM event_waitlist WHERE event_id = :eventId
            ) audience
            WHERE audience.user_id <> :actor
            """)
            .setParameter("kind", kind.name())
            .setParameter("title", Objects.requireNonNullElse(event.getTitle(), "Untitled event"))
            .setParameter("eventDate", event.getDate())
            .setParameter("eventTime", event.getTime())
            .setParameter("eventLocation", event.getLocation())
            .setParameter("eventId", event.getId())
            .setParameter("actor", actorId)
            .executeUpdate();
    }

    static EventNotice.Kind changeKind(EventStatus previousStatus, LocalDate previousDate,
                                       String previousTime, String previousLocation, Event event) {
        if (event.getStatus() == EventStatus.CANCELLED && previousStatus != EventStatus.CANCELLED) {
            return EventNotice.Kind.CANCELLED;
        }
        if (previousStatus == EventStatus.SCHEDULED && event.getStatus() == EventStatus.SCHEDULED) {
            if (!Objects.equals(previousDate, event.getDate()) || !Objects.equals(previousTime, event.getTime())) {
                return EventNotice.Kind.RESCHEDULED;
            }
            if (!Objects.equals(normalizeLocation(previousLocation), normalizeLocation(event.getLocation()))) {
                return EventNotice.Kind.LOCATION_CHANGED;
            }
        }
        return null;
    }

    private static String normalizeLocation(String value) {
        return value == null ? "" : value.strip();
    }

    private record EventLink(UUID clubId, boolean publicEvent) {}

    public List<EventNotice.View> list(UUID recipientId) {
        List<EventNotice> inbox = em.createQuery("""
            SELECT n FROM EventNotice n WHERE n.recipientId = :recipient
            ORDER BY n.createdAt DESC, n.id DESC
            """, EventNotice.class)
            .setParameter("recipient", recipientId)
            .setMaxResults(50)
            .getResultList();
        if (inbox.isEmpty()) return List.of();

        // Link and metadata visibility come from current event visibility and club roles,
        // not from a snapshot that may predate leaving the club or privatizing the event.
        List<UUID> eventIds = inbox.stream().map(notice -> notice.eventId).distinct().toList();
        Map<UUID, EventLink> links = new HashMap<>();
        Set<UUID> clubIds = new HashSet<>();
        for (Object[] row : em.createQuery("""
                SELECT e.id, c.id, e.visibility FROM Event e JOIN e.club c WHERE e.id IN :eventIds
                """, Object[].class).setParameter("eventIds", eventIds).getResultList()) {
            UUID clubId = (UUID) row[1];
            links.put((UUID) row[0], new EventLink(clubId, row[2] == EventVisibility.PUBLIC));
            clubIds.add(clubId);
        }

        Set<UUID> memberOf = clubIds.isEmpty() ? Set.of() : new HashSet<>(em.createQuery("""
                SELECT m.club.id FROM Member m
                WHERE m.user.id = :recipient AND m.club.id IN :clubIds
                """, UUID.class)
                .setParameter("recipient", recipientId)
                .setParameter("clubIds", clubIds)
                .getResultList());
        return inbox.stream().map(notice -> {
            EventLink link = links.get(notice.eventId);
            if (link == null || (!link.publicEvent && !memberOf.contains(link.clubId))) {
                return notice.toView(null, null);
            }
            return notice.toView(link.clubId, link.publicEvent);
        }).toList();
    }

    public boolean hasUnread(UUID recipientId) {
        return !em.createQuery("""
            SELECT n.id FROM EventNotice n
            WHERE n.recipientId = :recipient AND n.readAt IS NULL
            """, UUID.class)
            .setParameter("recipient", recipientId)
            .setMaxResults(1)
            .getResultList().isEmpty();
    }

    @Transactional
    public void markRead(UUID recipientId, UUID noticeId) {
        em.createQuery("""
            UPDATE EventNotice n SET n.readAt = :now
            WHERE n.recipientId = :recipient AND n.id = :id AND n.readAt IS NULL
            """)
            .setParameter("recipient", recipientId)
            .setParameter("id", noticeId)
            .setParameter("now", Instant.now())
            .executeUpdate();
    }
}

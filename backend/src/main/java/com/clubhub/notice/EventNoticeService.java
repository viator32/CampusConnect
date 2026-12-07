package com.clubhub.notice;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;

@ApplicationScoped
public class EventNoticeService {

    @Inject EntityManager em;

    @Transactional(Transactional.TxType.MANDATORY)
    public void enqueueChanges(Event event, EventStatus previousStatus, LocalDate previousDate,
                               String previousTime, UUID actorId) {
        EventNotice.Kind kind = changeKind(previousStatus, previousDate, previousTime, event);
        if (kind == null) return;

        // Snapshot recipients in one insert, in the same transaction as the event update.
        em.createNativeQuery("""
            INSERT INTO event_notice (id, recipient_id, event_id, kind, event_title, event_date, event_time)
            SELECT gen_random_uuid(), eu.user_id, eu.event_id, :kind, :title,
                   CAST(:eventDate AS date), CAST(:eventTime AS varchar)
            FROM event_user eu
            WHERE eu.event_id = :eventId AND eu.user_id <> :actor
            """)
            .setParameter("kind", kind.name())
            .setParameter("title", Objects.requireNonNullElse(event.getTitle(), "Untitled event"))
            .setParameter("eventDate", event.getDate())
            .setParameter("eventTime", event.getTime())
            .setParameter("eventId", event.getId())
            .setParameter("actor", actorId)
            .executeUpdate();
    }

    static EventNotice.Kind changeKind(EventStatus previousStatus, LocalDate previousDate,
                                       String previousTime, Event event) {
        if (event.getStatus() == EventStatus.CANCELLED && previousStatus != EventStatus.CANCELLED) {
            return EventNotice.Kind.CANCELLED;
        }
        if (previousStatus == EventStatus.SCHEDULED && event.getStatus() == EventStatus.SCHEDULED
                && (!Objects.equals(previousDate, event.getDate())
                    || !Objects.equals(previousTime, event.getTime()))) {
            return EventNotice.Kind.RESCHEDULED;
        }
        return null;
    }

    public List<EventNotice.View> list(UUID recipientId) {
        return em.createQuery("""
            SELECT n FROM EventNotice n WHERE n.recipientId = :recipient
            ORDER BY n.createdAt DESC, n.id DESC
            """, EventNotice.class)
            .setParameter("recipient", recipientId)
            .setMaxResults(50)
            .getResultList().stream().map(EventNotice::toView).toList();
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

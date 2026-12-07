package com.clubhub.checkin;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotFoundException;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.MemberRole;
import com.clubhub.repository.EventRepository;

@ApplicationScoped
public class EventCheckInService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pattern CODE = Pattern.compile("[A-Za-z0-9_-]{43}");

    @Inject EventRepository events;
    @Inject EntityManager em;

    public record Challenge(String code, Instant expiresAt) {
        @Override public String toString() { return "Check-in challenge [code redacted, expiresAt=" + expiresAt + "]"; }
    }
    public record Attendance(Instant checkedInAt) {}
    public record Attendee(UUID userId, String username, Instant checkedInAt, boolean registered) {}
    public record Roster(int confirmedCount, int checkedInCount, List<Attendee> attendees) {}

    @Transactional
    public Roster organizerRoster(UUID eventId, UUID actor) {
        Event event = requireEvent(eventId);
        requireOrganizer(event, actor);
        return roster(event);
    }

    @Transactional
    public Challenge issue(UUID eventId, UUID actor) {
        Event event = requireEvent(eventId);
        requireOrganizer(event, actor);
        requireOpen(event);

        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String code = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant expires = Instant.now().truncatedTo(ChronoUnit.SECONDS).plusSeconds(180);
        em.createNativeQuery("""
                INSERT INTO event_checkin_challenge(event_id, code_hash, expires_at)
                VALUES (:eventId, :hash, :expires)
                ON CONFLICT(event_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at
                """).setParameter("eventId", eventId).setParameter("hash", digest(code))
                .setParameter("expires", expires).executeUpdate();
        return new Challenge(code, expires);
    }

    @Transactional
    public Attendance self(UUID eventId, UUID actor, String code) {
        Event event = requireEvent(eventId);
        requireConfirmed(event, actor);
        requireOpen(event);
        if (!validCode(code) || em.createNativeQuery("""
                SELECT 1 FROM event_checkin_challenge
                WHERE event_id = :eventId AND code_hash = :hash AND expires_at > clock_timestamp()
                """).setParameter("eventId", eventId).setParameter("hash", digest(code)).getResultList().isEmpty()) {
            throw new BadRequestException("Use the organizer's current check-in code.");
        }
        mark(eventId, actor);
        Number seconds = (Number) em.createNativeQuery("""
                SELECT CAST(FLOOR(EXTRACT(EPOCH FROM checked_in_at)) AS BIGINT)
                FROM event_checkin WHERE event_id = :eventId AND user_id = :userId
                """).setParameter("eventId", eventId).setParameter("userId", actor).getSingleResult();
        return new Attendance(Instant.ofEpochSecond(seconds.longValue()));
    }

    @Transactional
    public Roster manual(UUID eventId, UUID actor, UUID attendeeId, boolean checkedIn) {
        Event event = requireEvent(eventId);
        requireOrganizer(event, actor);
        if (checkedIn) {
            requireConfirmed(event, attendeeId);
            requireOpen(event);
            mark(eventId, attendeeId);
        } else {
            em.createNativeQuery("DELETE FROM event_checkin WHERE event_id = :eventId AND user_id = :userId")
                    .setParameter("eventId", eventId).setParameter("userId", attendeeId).executeUpdate();
        }
        return roster(event);
    }

    private Event requireEvent(UUID id) {
        Event event = events.findByIdForUpdate(id);
        if (event == null) throw new NotFoundException("Event not found.");
        return event;
    }

    static void requireOrganizer(Event event, UUID actor) {
        if (actor == null || event.getClub() == null || event.getClub().getMembersList().stream().noneMatch(m ->
                m.getUser() != null && actor.equals(m.getUser().getId())
                        && (m.getRole() == MemberRole.ADMIN || m.getRole() == MemberRole.MODERATOR))) {
            throw new ForbiddenException("Only a club organizer can manage check-in.");
        }
    }

    static void requireConfirmed(Event event, UUID userId) {
        if (userId == null || event.getAttendees().stream().noneMatch(user -> userId.equals(user.getId()))) {
            throw new ForbiddenException("A confirmed RSVP is required for check-in.");
        }
    }

    static void requireOpen(Event event) {
        if (event.getStatus() != EventStatus.SCHEDULED) throw new BadRequestException("Check-in is closed.");
    }

    static boolean validCode(String code) {
        return code != null && CODE.matcher(code).matches();
    }

    static String digest(String code) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(code.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Check-in hashing is unavailable", e);
        }
    }

    private void mark(UUID eventId, UUID userId) {
        em.createNativeQuery("""
                INSERT INTO event_checkin(event_id, user_id, checked_in_at)
                VALUES (:eventId, :userId, clock_timestamp()) ON CONFLICT(event_id, user_id) DO NOTHING
                """).setParameter("eventId", eventId).setParameter("userId", userId).executeUpdate();
    }

    private Roster roster(Event event) {
        var attendees = new ArrayList<Attendee>();
        for (Object value : em.createNativeQuery("""
                SELECT u.id, u.username, CAST(FLOOR(EXTRACT(EPOCH FROM c.checked_in_at)) AS BIGINT),
                       r.user_id IS NOT NULL
                FROM (
                    SELECT user_id FROM event_user WHERE event_id = :eventId
                    UNION
                    SELECT user_id FROM event_checkin WHERE event_id = :eventId
                ) participants
                JOIN users u ON u.id = participants.user_id
                LEFT JOIN event_user r ON r.event_id = :eventId AND r.user_id = u.id
                LEFT JOIN event_checkin c ON c.event_id = :eventId AND c.user_id = u.id
                ORDER BY LOWER(u.username), u.id
                """).setParameter("eventId", event.getId()).getResultList()) {
            Object[] row = (Object[]) value;
            attendees.add(new Attendee(UUID.fromString(row[0].toString()), (String) row[1],
                    row[2] == null ? null : Instant.ofEpochSecond(((Number) row[2]).longValue()),
                    Boolean.TRUE.equals(row[3])));
        }
        return countRoster(attendees);
    }

    static Roster countRoster(List<Attendee> rows) {
        int confirmed = 0;
        int checkedIn = 0;
        for (Attendee attendee : rows) {
            if (attendee.registered()) confirmed++;
            if (attendee.checkedInAt() != null) checkedIn++;
        }
        return new Roster(confirmed, checkedIn, List.copyOf(rows));
    }
}

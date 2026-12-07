package com.clubhub.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;
import com.clubhub.entity.dto.PublicEventDTO;

@ApplicationScoped
public class EventRepository {

	private static final String PUBLIC_EVENT_PROJECTION = """
			SELECT new com.clubhub.entity.dto.PublicEventDTO(e.id, e.title, e.description, e.date, e.time,
					e.location, c.id, c.name, e.status, e.visibility)
			FROM Event e JOIN e.club c
			WHERE e.visibility = :visibility
			""";

	@Inject
	EntityManager em;

	public void save(Event event) {
		em.persist(event);
	}

	public Event findById(UUID id) {
		return em.find(Event.class, id);
	}

	public Event findByIdForUpdate(UUID id) {
		return em.createQuery("SELECT e FROM Event e WHERE e.id = :id", Event.class)
				.setParameter("id", id)
				.setLockMode(LockModeType.PESSIMISTIC_WRITE)
				.getSingleResultOrNull();
	}

	public List<PublicEventDTO> findUpcomingPublic(LocalDate from, LocalDate through, LocalDate today,
			String currentLocalTime, int offset, int limit) {
		return em.createQuery(PUBLIC_EVENT_PROJECTION + """
				 AND e.status = :status AND e.date BETWEEN :from AND :through
				 AND (e.date > :today OR e.time >= :currentLocalTime)
				ORDER BY e.date, e.time, e.id
				""", PublicEventDTO.class)
				.setParameter("visibility", EventVisibility.PUBLIC)
				.setParameter("status", EventStatus.SCHEDULED)
				.setParameter("from", from)
				.setParameter("through", through)
				.setParameter("today", today)
				.setParameter("currentLocalTime", currentLocalTime)
				.setFirstResult(offset)
				.setMaxResults(limit)
				.getResultList();
	}

	public Optional<PublicEventDTO> findPublicDetails(UUID id) {
		return em.createQuery(PUBLIC_EVENT_PROJECTION + " AND e.id = :id", PublicEventDTO.class)
				.setParameter("visibility", EventVisibility.PUBLIC)
				.setParameter("id", id)
				.getResultList().stream().findFirst();
	}

	public Event update(Event event) {
		return em.merge(event);
	}

	public boolean hasRecordedCheckIns(UUID eventId) {
		return !em.createNativeQuery("SELECT 1 FROM event_checkin WHERE event_id = :eventId")
				.setParameter("eventId", eventId)
				.setMaxResults(1)
				.getResultList().isEmpty();
	}

	public void delete(UUID id) {
		Event e = em.find(Event.class, id);
		if (e != null) {
			em.remove(e);
		}
	}

	public List<Event> findFeedForUser(UUID userId, int offset, int limit) {
		String jpql = "SELECT e FROM Event e JOIN e.club c JOIN c.membersList m "
				+ "WHERE m.user.id = :userId AND e.createdAt >= m.joinedAt ORDER BY e.createdAt DESC, e.id DESC";
		return em.createQuery(jpql, Event.class)
				.setParameter("userId", userId)
				.setFirstResult(offset)
				.setMaxResults(limit)
				.getResultList();
	}

	public List<Event> findByClub(UUID clubId, int offset, int limit) {
		String jpql = "SELECT e FROM Event e WHERE e.club.id = :clubId ORDER BY e.createdAt DESC, e.id DESC";
		return em.createQuery(jpql, Event.class)
				.setParameter("clubId", clubId)
				.setFirstResult(offset)
				.setMaxResults(limit)
				.getResultList();
	}

	public long countEventsAttendedByUser(UUID userId) {
		return em.createQuery(
				"SELECT COUNT(e) FROM Event e JOIN e.attendees u WHERE u.id = :userId",
				Long.class)
				.setParameter("userId", userId)
				.getSingleResult();
	}
}

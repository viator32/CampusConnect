package com.clubhub.repository;

import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventWaitlistEntry;
import com.clubhub.entity.User;

@ApplicationScoped
public class EventWaitlistRepository {

	@Inject
	EntityManager em;

	public void enqueue(Event event, User user) {
		em.persist(new EventWaitlistEntry(event, user));
	}

	public EventWaitlistEntry find(UUID eventId, UUID actorId) {
		return em.createQuery("""
				SELECT w FROM EventWaitlistEntry w
				WHERE w.event.id = :eventId AND w.user.id = :actorId
				""", EventWaitlistEntry.class)
				.setParameter("eventId", eventId)
				.setParameter("actorId", actorId)
				.getSingleResultOrNull();
	}

	public Integer position(UUID eventId, UUID actorId) {
		EventWaitlistEntry entry = find(eventId, actorId);
		if (entry == null) {
			return null;
		}
		Long aheadOrCurrent = em.createQuery("""
				SELECT COUNT(w) FROM EventWaitlistEntry w
				WHERE w.event.id = :eventId AND w.id <= :entryId
				""", Long.class)
				.setParameter("eventId", eventId)
				.setParameter("entryId", entry.getId())
				.getSingleResult();
		return Math.toIntExact(aheadOrCurrent);
	}

	public EventWaitlistEntry findFirst(UUID eventId) {
		return em.createQuery("""
				SELECT w FROM EventWaitlistEntry w WHERE w.event.id = :eventId ORDER BY w.id
				""", EventWaitlistEntry.class)
				.setParameter("eventId", eventId)
				.setMaxResults(1)
				.getSingleResultOrNull();
	}

	public void remove(EventWaitlistEntry entry) {
		em.remove(entry);
	}
}

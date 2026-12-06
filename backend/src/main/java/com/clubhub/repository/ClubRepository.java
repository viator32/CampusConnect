package com.clubhub.repository;

import java.util.List;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.NoResultException;
import jakarta.persistence.TypedQuery;

import com.clubhub.entity.Club;
import com.clubhub.entity.dto.ClubCatalogEntry;
import com.clubhub.entity.Preference;

@ApplicationScoped
public class ClubRepository {

	@Inject
	EntityManager em;

	public List<Club> findAll() {
		return em.createQuery("""
				 SELECT DISTINCT c FROM Club c
				 LEFT JOIN FETCH c.events
				 LEFT JOIN FETCH c.posts
				 LEFT JOIN FETCH c.membersList
				LEFT JOIN FETCH c.forumThreads
				 """, Club.class)
				.getResultList();
	}

	/** Projects only catalog fields: collection fetch joins defeat SQL pagination. */
	public List<ClubCatalogEntry> search(String name, String category, Preference interest,
			Integer minMembers, Integer maxMembers, int page, int size, ClubCatalogSort sort) {
		String jpql = """
				SELECT new com.clubhub.entity.dto.ClubCatalogEntry(
					c.id, c.name, c.description, c.category, c.subject, c.interest, c.location,
					c.avatarBucket, c.avatarObject, c.isJoined, SIZE(c.membersList), SIZE(c.events), SIZE(c.posts))
				FROM Club c
				""" + filters(name, category, interest, minMembers, maxMembers) + sort.orderBy();

		var query = em.createQuery(jpql, ClubCatalogEntry.class);
		bindFilters(query, name, category, interest, minMembers, maxMembers);
		return query.setFirstResult(Math.multiplyExact(page, size))
				.setMaxResults(size)
				.getResultList();
	}

	public long countSearch(String name, String category, Preference interest,
			Integer minMembers, Integer maxMembers) {
		var query = em.createQuery("SELECT COUNT(c) FROM Club c "
				+ filters(name, category, interest, minMembers, maxMembers), Long.class);
		bindFilters(query, name, category, interest, minMembers, maxMembers);
		return query.getSingleResult();
	}

	private static String filters(String name, String category, Preference interest,
			Integer minMembers, Integer maxMembers) {
		StringBuilder query = new StringBuilder(" WHERE 1=1");
		if (name != null) query.append(" AND LOWER(c.name) LIKE LOWER(CONCAT('%', :name, '%'))");
		if (category != null) query.append(" AND c.category = :category");
		if (interest != null) query.append(" AND c.interest = :interest");
		if (minMembers != null) query.append(" AND c.members >= :minMembers");
		if (maxMembers != null) query.append(" AND c.members <= :maxMembers");
		return query.toString();
	}

	private static void bindFilters(TypedQuery<?> query, String name, String category,
			Preference interest, Integer minMembers, Integer maxMembers) {
		if (name != null) query.setParameter("name", name);
		if (category != null) query.setParameter("category", category);
		if (interest != null) query.setParameter("interest", interest);
		if (minMembers != null) query.setParameter("minMembers", minMembers);
		if (maxMembers != null) query.setParameter("maxMembers", maxMembers);
	}

	public Club findById(UUID id) {
		try {
			return em.createQuery("""
					SELECT DISTINCT c FROM Club c
					LEFT JOIN FETCH c.events e
					LEFT JOIN FETCH e.attendees
					LEFT JOIN FETCH c.posts
					LEFT JOIN FETCH c.membersList
					LEFT JOIN FETCH c.forumThreads
					WHERE c.id = :id
					""", Club.class)
					.setParameter("id", id)
					.getSingleResult();
		} catch (NoResultException e) {
			return null;
		}
	}

	public void save(Club club) {
		em.persist(club);
	}

	public Club update(Club club) {
		return em.merge(club);
	}

	public void delete(UUID id) {
		Club club = findById(id);
		if (club != null) {
			em.remove(club);
		}
	}

	public long countAll() {
		return em.createQuery("SELECT COUNT(c) FROM Club c", Long.class)
				.getSingleResult();
	}

}

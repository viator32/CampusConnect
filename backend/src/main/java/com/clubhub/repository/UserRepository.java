package com.clubhub.repository;

import java.util.List;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.NoResultException;
import jakarta.transaction.Transactional;

import com.clubhub.entity.User;

@ApplicationScoped
public class UserRepository {

	@Inject
	EntityManager em;

	public User findById(UUID id) {
		try {
			return em.createQuery("""
					SELECT DISTINCT u FROM User u
					LEFT JOIN FETCH u.memberships m
					LEFT JOIN FETCH m.club
					WHERE u.id = :id
					""", User.class).setParameter("id", id).getSingleResult();
		} catch (NullPointerException e) {
			return null;
		}
	}

	public List<User> findAll() {
		return em.createQuery("""
				SELECT DISTINCT u FROM User u
				LEFT JOIN FETCH u.memberships m
				LEFT JOIN FETCH m.club
				""", User.class).getResultList();
	}

	public User findByEmail(String email) {
		try {
			return em.createQuery(
					"SELECT u FROM User u WHERE u.email = :email",
					User.class)
					.setParameter("email", email)
					.getSingleResult();
		} catch (NoResultException e) {
			return null;
		}
	}

	public void save(User user) {
		em.persist(user);
	}

	public User update(User user) {
		return em.merge(user);
	}

	/** Replaces only the hash read by the caller so a concurrent password change wins. */
	@Transactional
	public boolean replacePasswordHash(UUID id, String previousHash, String newHash) {
		return em.createQuery("""
				UPDATE User u SET u.passwordHash = :newHash
				WHERE u.id = :id AND u.passwordHash = :previousHash
				""")
				.setParameter("id", id)
				.setParameter("previousHash", previousHash)
				.setParameter("newHash", newHash)
				.executeUpdate() == 1;
	}

	public void delete(UUID id) {
		User user = findById(id);
		if (user != null) {
			em.remove(user);
		}
	}

}

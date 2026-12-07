package com.clubhub.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;

/** Claims an issued invitation within the caller's signup transaction. */
@ApplicationScoped
public class SignupInvitationRepository {
	@Inject EntityManager em;

	public boolean claim(String hash, String email) {
		return em.createNativeQuery("""
				UPDATE signup_invitations SET consumed_at = CURRENT_TIMESTAMP
				WHERE token_hash = :hash AND email = :email
				  AND consumed_at IS NULL AND expires_at > CURRENT_TIMESTAMP
				""")
				.setParameter("hash", hash)
				.setParameter("email", email)
				.executeUpdate() == 1;
	}
}

package com.clubhub.resource;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.UUID;

import jakarta.ws.rs.core.Response.Status;

import org.junit.jupiter.api.Test;

import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ForbiddenException;

class UserResourceOwnershipTest {

	@Test
	void allowsTheAccountOwner() {
		UUID accountId = UUID.randomUUID();

		assertDoesNotThrow(() -> UserResourceImpl.requireAccountOwner(accountId, accountId));
	}

	@Test
	void deniesASeparateAccount() {
		UUID accountId = UUID.randomUUID();
		UUID actorId = UUID.randomUUID();

		ForbiddenException failure = assertThrows(ForbiddenException.class,
				() -> UserResourceImpl.requireAccountOwner(accountId, actorId));

		assertEquals(Status.FORBIDDEN, failure.getStatus());
		assertEquals(ClubHubErrorCode.INSUFFICIENT_PERMISSIONS, failure.getPayload().getErrorCode());
	}

	@Test
	void deniesMissingAuthenticatedIdentity() {
		UUID accountId = UUID.randomUUID();

		assertThrows(ForbiddenException.class, () -> UserResourceImpl.requireAccountOwner(accountId, null));
	}
}

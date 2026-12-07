package com.clubhub.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Proxy;
import java.util.UUID;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.ws.rs.core.Response.Status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import com.clubhub.entity.Club;
import com.clubhub.entity.Member;
import com.clubhub.entity.MemberRole;
import com.clubhub.entity.User;
import com.clubhub.exception.ForbiddenException;
import com.clubhub.repository.ClubRepository;

class ClubDeletionPolicyTest {

	private final ClubService service = new ClubService();
	private final Club club = new Club();
	private int deletions;

	@BeforeEach
	void setUp() {
		club.setId(UUID.randomUUID());
		service.em = (EntityManager) Proxy.newProxyInstance(EntityManager.class.getClassLoader(),
				new Class<?>[]{EntityManager.class}, (proxy, method, args) -> {
					assertEquals("find", method.getName());
					assertEquals(Club.class, args[0]);
					assertEquals(club.getId(), args[1]);
					assertEquals(LockModeType.PESSIMISTIC_WRITE, args[2]);
					return club;
				});
		service.clubRepository = new ClubRepository() {
			@Override
			public void delete(UUID id) {
				assertEquals(club.getId(), id);
				deletions++;
			}
		};
	}

	@Test
	void allowsTheClubAdmin() {
		UUID actor = addMember(MemberRole.ADMIN);

		assertTrue(service.deleteClub(club.getId(), actor));
		assertEquals(1, deletions);
	}

	@ParameterizedTest
	@EnumSource(value = MemberRole.class, names = {"MEMBER", "MODERATOR"})
	void deniesNonAdminMembers(MemberRole role) {
		UUID actor = addMember(role);

		assertForbiddenWithoutDeleting(actor);
	}

	@Test
	void deniesAUserOutsideTheClub() {
		addMember(MemberRole.ADMIN);

		assertForbiddenWithoutDeleting(UUID.randomUUID());
	}

	private UUID addMember(MemberRole role) {
		User user = new User();
		user.setId(UUID.randomUUID());
		Member member = new Member();
		member.setUser(user);
		member.setClub(club);
		member.setRole(role);
		club.getMembersList().add(member);
		return user.getId();
	}

	private void assertForbiddenWithoutDeleting(UUID actor) {
		ForbiddenException failure = assertThrows(ForbiddenException.class, () -> service.deleteClub(club.getId(), actor));

		assertEquals(Status.FORBIDDEN, failure.getStatus());
		assertEquals(0, deletions);
	}
}

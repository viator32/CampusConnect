package com.clubhub.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.Query;

import org.junit.jupiter.api.Test;

import com.clubhub.entity.Club;
import com.clubhub.entity.Member;
import com.clubhub.entity.MemberRole;
import com.clubhub.entity.User;
import com.clubhub.exception.ForbiddenException;
import com.clubhub.exception.NotFoundException;
import com.clubhub.exception.ValidationException;

class ClubLeadershipHandoverTest {
	private final Club club = new Club();
	private final ClubService service = new ClubService();
	private final Map<String, Object> audit = new HashMap<>();
	private int auditWrites;
	private final Member first = member(MemberRole.ADMIN);
	private final Member next = member(MemberRole.MEMBER);

	ClubLeadershipHandoverTest() {
		club.setId(UUID.randomUUID());
		Query query = (Query) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Query.class },
				(proxy, method, args) -> switch (method.getName()) {
					case "setParameter" -> {
						audit.put((String) args[0], args[1]);
						yield proxy;
					}
					case "executeUpdate" -> {
						auditWrites++;
						yield 1;
					}
					default -> throw new AssertionError(method.getName());
				});
		service.em = (EntityManager) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { EntityManager.class },
				(proxy, method, args) -> switch (method.getName()) {
					case "find" -> {
						assertEquals(Club.class, args[0]);
						assertEquals(club.getId(), args[1]);
						assertEquals(LockModeType.PESSIMISTIC_WRITE, args[2]);
						yield club;
					}
					case "createNativeQuery" -> {
						assertTrue(((String) args[0]).contains("club_leadership_handover"));
						yield query;
					}
					default -> throw new AssertionError(method.getName());
				});
	}

	private Member member(MemberRole role) {
		User user = new User();
		user.setId(UUID.randomUUID());
		Member member = new Member();
		member.setId(UUID.randomUUID());
		member.setClub(club);
		member.setUser(user);
		member.setRole(role);
		club.getMembersList().add(member);
		return member;
	}

	@Test
	void handsOverAndRetainsModeration() {
		service.handoverLeadership(club.getId(), next.getId(), true, first.getUser().getId());
		assertEquals(MemberRole.ADMIN, next.getRole());
		assertEquals(MemberRole.MODERATOR, first.getRole());
		assertEquals(1, auditWrites);
		assertEquals(first.getId(), audit.get("fromMemberId"));
		assertEquals(next.getId(), audit.get("toMemberId"));
		assertEquals("MODERATOR", audit.get("actorRole"));
		assertEquals("MEMBER", audit.get("targetRole"));
	}

	@Test
	void switchesLeadershipWithoutKeepingModeration() {
		service.handoverLeadership(club.getId(), next.getId(), false, first.getUser().getId());
		assertEquals(MemberRole.ADMIN, next.getRole());
		assertEquals(MemberRole.MEMBER, first.getRole());
		assertEquals(1, auditWrites);
	}

	@Test
	void rejectsSelfUnknownMemberAndNonAdminWithoutChanges() {
		assertThrows(ValidationException.class, () -> service.handoverLeadership(
				club.getId(), first.getId(), true, first.getUser().getId()));
		assertThrows(NotFoundException.class, () -> service.handoverLeadership(
				club.getId(), UUID.randomUUID(), true, first.getUser().getId()));
		assertThrows(ForbiddenException.class, () -> service.handoverLeadership(
				club.getId(), first.getId(), true, next.getUser().getId()));
		assertEquals(MemberRole.ADMIN, first.getRole());
		assertEquals(MemberRole.MEMBER, next.getRole());
		assertEquals(0, auditWrites);
	}
}

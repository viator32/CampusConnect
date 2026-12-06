package com.clubhub.resource;

import java.lang.reflect.Proxy;
import java.util.UUID;

import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.container.ContainerRequestContext;

import com.clubhub.entity.Club;
import com.clubhub.entity.Event;
import com.clubhub.entity.Member;
import com.clubhub.entity.MemberRole;
import com.clubhub.entity.User;
import com.clubhub.entity.mapper.EventMapper;
import com.clubhub.service.EventService;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EventResourcePrivacyTest {
	private static final UUID ORGANIZER_ID = UUID.randomUUID();
	private static final UUID ATTENDEE_ID = UUID.randomUUID();

	@Test
	void ordinaryEventDtoPreservesParticipationWithoutContactDetails() {
		Event event = event(MemberRole.MEMBER);
		var dto = EventMapper.toDTO(event);
		var attendee = new ObjectMapper().valueToTree(dto.getAttendees().getFirst());

		assertEquals(1, dto.getAttendeesCount());
		assertEquals(ATTENDEE_ID.toString(), attendee.path("id").asText());
		assertEquals("Alex, Jr.", attendee.path("username").asText());
		assertFalse(attendee.has("email"));
		assertFalse(attendee.has("description"));
		assertFalse(attendee.has("memberships"));
	}

	@ParameterizedTest
	@EnumSource(value = MemberRole.class, names = {"ADMIN", "MODERATOR"})
	void clubEventOrganizersCanDownloadContacts(MemberRole role) {
		Event event = event(role);
		var export = resource(event).downloadAttendees(event.getId(), context(ORGANIZER_ID));

		assertTrue(export.getFileName().endsWith("-attendees.csv"));
		assertEquals("name,email\r\n\"Alex, Jr.\",\"alex@example.test\"", export.getData());
	}

	@Test
	void exportRequiresClubOrganizerRole() {
		Event event = event(MemberRole.MEMBER);
		var resource = resource(event);

		assertThrows(ForbiddenException.class, () -> resource.downloadAttendees(event.getId(), context(ORGANIZER_ID)));
		assertThrows(ForbiddenException.class, () -> resource.downloadAttendees(event.getId(), context(ATTENDEE_ID)));
	}

	private static Event event(MemberRole role) {
		var organizer = new User();
		organizer.setId(ORGANIZER_ID);
		var membership = new Member();
		membership.setId(UUID.randomUUID());
		membership.setUser(organizer);
		membership.setRole(role);

		var club = new Club();
		club.setId(UUID.randomUUID());
		club.getMembersList().add(membership);
		membership.setClub(club);

		var attendee = new User();
		attendee.setId(ATTENDEE_ID);
		attendee.setUsername("Alex, Jr.");
		attendee.setEmail("alex@example.test");
		attendee.setDescription("Personal profile");

		var event = new Event();
		event.setId(UUID.randomUUID());
		event.setClub(club);
		event.getAttendees().add(attendee);
		return event;
	}

	private static EventResourceImpl resource(Event event) {
		var resource = new EventResourceImpl();
		resource.eventService = new EventService() {
			@Override
			public Event getEventById(UUID id) {
				assertEquals(event.getId(), id);
				return event;
			}
		};
		return resource;
	}

	private static ContainerRequestContext context(UUID userId) {
		return (ContainerRequestContext) Proxy.newProxyInstance(
				ContainerRequestContext.class.getClassLoader(),
				new Class<?>[] { ContainerRequestContext.class },
				(proxy, method, args) -> {
					if ("getProperty".equals(method.getName()) && "userId".equals(args[0])) {
						return userId;
					}
					throw new UnsupportedOperationException(method.getName());
				});
	}
}

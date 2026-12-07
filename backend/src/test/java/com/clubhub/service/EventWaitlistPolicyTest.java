package com.clubhub.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDateTime;
import java.util.UUID;

import jakarta.ws.rs.BadRequestException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.clubhub.entity.Club;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;
import com.clubhub.entity.Member;
import com.clubhub.entity.User;
import com.clubhub.entity.dto.EventAttendanceDTO;
import com.clubhub.entity.dto.EventDTO;
import com.fasterxml.jackson.databind.ObjectMapper;

class EventWaitlistPolicyTest {

	private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 7, 12, 0);
	private final Event event = new Event();
	private final Clinic clinic = new Clinic();

	private static class Clinic {
		private final EventAttendanceService service = TestWaitlistRepository.service();

		private EventAttendanceDTO join(Event event, User actor) {
			return service.joinLocked(event, actor, NOW);
		}

		private EventAttendanceDTO status(Event event, User actor) {
			return service.status(event, actor.getId());
		}

		private EventAttendanceDTO leave(Event event, User actor) {
			return service.leaveLocked(event, actor.getId(), NOW);
		}
	}

	@BeforeEach
	void setUp() {
		event.setId(UUID.randomUUID());
		event.setClub(new Club());
		event.setDate(NOW.toLocalDate().plusDays(1));
		event.setTime("18:00");
		event.setVisibility(EventVisibility.PUBLIC);
		event.setCapacity(1);
	}

	@Test
	void onePlaceAndAnIdempotentFirstComeFirstServedQueue() {
		User first = user(), next = user(), third = user();
		assertEquals(EventAttendanceDTO.CONFIRMED, clinic.join(event, first));
		assertEquals(EventAttendanceDTO.waiting(1), clinic.join(event, next));
		assertEquals(EventAttendanceDTO.waiting(1), clinic.join(event, next));
		assertEquals(EventAttendanceDTO.waiting(2), clinic.join(event, third));
		assertEquals(1, event.getAttendees().size());

		assertEquals(EventAttendanceDTO.NOT_REGISTERED, clinic.leave(event, first));
		assertEquals(EventAttendanceDTO.CONFIRMED, clinic.status(event, next));
		assertEquals(EventAttendanceDTO.waiting(1), clinic.status(event, third));
		assertEquals(1, event.getAttendees().size());

		assertEquals(EventAttendanceDTO.NOT_REGISTERED, clinic.leave(event, third));
		assertEquals(EventAttendanceDTO.NOT_REGISTERED, clinic.status(event, third));
	}

	@Test
	void excludesFormerNonmemberAndRetainsEligibleMemberAfterEventBecomesPrivate() {
		User first = user(), outsider = user(), member = user();
		clinic.join(event, first);
		clinic.join(event, outsider);
		clinic.join(event, member);

		Member membership = new Member();
		membership.setUser(member);
		event.getClub().getMembersList().add(membership);
		event.setVisibility(EventVisibility.PRIVATE);

		clinic.leave(event, first);
		assertEquals(EventAttendanceDTO.NOT_REGISTERED, clinic.status(event, outsider));
		assertEquals(EventAttendanceDTO.CONFIRMED, clinic.status(event, member));
		assertEquals(1, event.getAttendees().size());
	}

	@Test
	void doesNotPromoteAfterCancellationAndKeepsWithdrawalAvailable() {
		User first = user(), next = user();
		clinic.join(event, first);
		clinic.join(event, next);
		event.setStatus(EventStatus.CANCELLED);

		assertEquals(EventAttendanceDTO.NOT_REGISTERED, clinic.leave(event, first));
		assertEquals(EventAttendanceDTO.waiting(1), clinic.status(event, next));
		assertEquals(EventAttendanceDTO.NOT_REGISTERED, clinic.leave(event, next));
		assertTrue(event.getAttendees().isEmpty());
	}

	@Test
	void rejectsAZeroOrOversubscribedCapacityAndKeepsUnlimitedOptional() {
		event.getAttendees().add(user());
		event.getAttendees().add(user());
		assertThrows(BadRequestException.class, () -> EventAttendanceService.validateCapacity(event, 0));
		assertThrows(BadRequestException.class, () -> EventAttendanceService.validateCapacity(event, 1));
		assertDoesNotThrow(() -> EventAttendanceService.validateCapacity(event, 2));
		assertDoesNotThrow(() -> EventAttendanceService.validateCapacity(event, null));
	}

	@Test
	void treatsAnExplicitNullCapacityAsUnlimitedAndOmissionAsUnchanged() throws Exception {
		ObjectMapper json = new ObjectMapper();
		assertFalse(json.readValue("{}", EventDTO.class).isCapacitySpecified());
		assertTrue(json.readValue("{\"capacity\":5}", EventDTO.class).isCapacitySpecified());
		EventDTO unlimited = json.readValue("{\"capacity\":null}", EventDTO.class);
		assertTrue(unlimited.isCapacitySpecified());
		assertNull(unlimited.getCapacity());
		assertFalse(json.valueToTree(unlimited).has("capacitySpecified"));
	}

	private static User user() {
		User user = new User();
		user.setId(UUID.randomUUID());
		return user;
	}
}

package com.clubhub.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import com.clubhub.entity.Club;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.Member;
import com.clubhub.entity.MemberRole;
import com.clubhub.entity.User;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ValidationException;
import com.clubhub.repository.EventRepository;

class EventServiceTest {

	private final EventService service = new EventService();
	private final Event event = new Event();
	private final User user = new User();
	private int deletions;
	private boolean historicalCheckIn;

	@BeforeEach
	void setUp() {
		event.setId(UUID.randomUUID());
		user.setId(UUID.randomUUID());
		Club club = new Club();
		club.setId(UUID.randomUUID());
		club.getEvents().add(event);
		Member member = new Member();
		member.setRole(MemberRole.ADMIN);
		member.setUser(user);
		club.getMembersList().add(member);
		event.setClub(club);
		service.eventRepository = new EventRepository() {
			@Override
			public Event findByIdForUpdate(UUID id) {
				assertEquals(event.getId(), id);
				return event;
			}

			@Override
			public boolean hasRecordedCheckIns(UUID id) {
				assertEquals(event.getId(), id);
				return historicalCheckIn;
			}

			@Override
			public void delete(UUID id) {
				assertEquals(event.getId(), id);
				deletions++;
			}
		};
		service.attendance = TestWaitlistRepository.service();
		service.userService = new UserService() {
			@Override
			public User getUserById(UUID id) {
				assertEquals(user.getId(), id);
				return user;
			}
		};
	}

	@Test
	void acceptsAScheduledEventOnce() {
		service.joinEvent(event.getId(), user.getId());
		service.joinEvent(event.getId(), user.getId());

		assertEquals(1, event.getAttendees().size());
		assertTrue(event.getAttendees().contains(user));
	}

	@ParameterizedTest
	@EnumSource(value = EventStatus.class, names = {"CANCELLED", "COMPLETED"})
	void rejectsNewRegistrationsForClosedEvents(EventStatus status) {
		event.setStatus(status);

		ValidationException failure = assertThrows(ValidationException.class,
				() -> service.joinEvent(event.getId(), user.getId()));

		assertEquals(ClubHubErrorCode.EVENT_REGISTRATION_CLOSED, failure.getPayload().getErrorCode());
		assertTrue(event.getAttendees().isEmpty());
	}

	@Test
	void preservesExistingRegistrationAndAllowsWithdrawalAfterCancellation() {
		event.getAttendees().add(user);
		event.setStatus(EventStatus.CANCELLED);

		service.joinEvent(event.getId(), user.getId());
		service.leaveEvent(event.getId(), user.getId());

		assertTrue(event.getAttendees().isEmpty());
	}

	@Test
	void deletesOnlyEventWithNoRegistrations() {
		service.deleteEvent(event.getClub().getId(), event.getId(), user.getId());

		assertEquals(1, deletions);
		assertTrue(event.getClub().getEvents().isEmpty());
	}

	@Test
	void preservesHistoricalCheckInEvenWithEmptyCurrentRoster() {
		historicalCheckIn = true;
		ValidationException failure = assertThrows(ValidationException.class,
				() -> service.deleteEvent(event.getClub().getId(), event.getId(), user.getId()));
		assertEquals(ClubHubErrorCode.EVENT_HAS_REGISTRATIONS, failure.getPayload().getErrorCode());
		assertEquals(0, deletions);
	}

	@Test
	void keepsConfirmedRosterAndEventIntact() {
		event.getAttendees().add(user);

		ValidationException failure = assertThrows(ValidationException.class,
				() -> service.deleteEvent(event.getClub().getId(), event.getId(), user.getId()));

		assertEquals(ClubHubErrorCode.EVENT_HAS_REGISTRATIONS, failure.getPayload().getErrorCode());
		assertEquals(0, deletions);
		assertTrue(event.getAttendees().contains(user));
		assertTrue(event.getClub().getEvents().contains(event));
	}

	@Test
	void keepsWaitlistEvenWithNoConfirmedRegistrations() {
		User waiting = new User();
		waiting.setId(UUID.randomUUID());
		service.attendance.waitlist.enqueue(event, waiting);

		ValidationException failure = assertThrows(ValidationException.class,
				() -> service.deleteEvent(event.getClub().getId(), event.getId(), user.getId()));

		assertEquals(ClubHubErrorCode.EVENT_HAS_REGISTRATIONS, failure.getPayload().getErrorCode());
		assertEquals(0, deletions);
		assertEquals(1, service.attendance.waitlist.position(event.getId(), waiting.getId()));
	}
}

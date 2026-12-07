package com.clubhub.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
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
import com.clubhub.entity.dto.EventDTO;
import com.clubhub.entity.dto.PublicEventDTO;
import com.clubhub.entity.mapper.EventMapper;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.NotFoundException;
import com.clubhub.exception.ValidationException;
import com.clubhub.repository.EventRepository;

class PublicEventServiceTest {

	private static final LocalDate TODAY = LocalDate.of(2026, 12, 7);
	private final UUID eventId = UUID.randomUUID();
	private final UUID userId = UUID.randomUUID();
	private final Club club = new Club();
	private final Event event = new Event();
	private final User user = new User();
	private LocalDate queriedFrom;
	private LocalDate queriedThrough;
	private int queriedOffset;
	private int queriedLimit;
	private final PublicEventService service = new PublicEventService() {
		@Override
		LocalDateTime campusNow() {
			return TODAY.atTime(12, 0);
		}
	};

	@BeforeEach
	void setUp() {
		club.setId(UUID.randomUUID());
		club.setName("Board Games");
		event.setId(eventId);
		event.setClub(club);
		event.setDate(TODAY.plusDays(2));
		event.setTime("18:30");
		user.setId(userId);
		service.eventRepository = new EventRepository() {
			@Override
			public Event findById(UUID id) {
				return eventId.equals(id) ? event : null;
			}

			@Override
			public Event findByIdForUpdate(UUID id) {
				return findById(id);
			}

			@Override
			public Optional<PublicEventDTO> findPublicDetails(UUID id) {
				return eventId.equals(id) && event.getVisibility() == EventVisibility.PUBLIC
						? Optional.of(publicDto()) : Optional.empty();
			}

			@Override
			public List<PublicEventDTO> findUpcomingPublic(LocalDate from, LocalDate through, LocalDate today,
					String currentLocalTime, int offset, int limit) {
				assertEquals(TODAY, today);
				assertEquals("12:00", currentLocalTime);
				queriedFrom = from;
				queriedThrough = through;
				queriedOffset = offset;
				queriedLimit = limit;
				return List.of(publicDto());
			}
		};
		service.attendanceService = TestWaitlistRepository.service();
		service.userService = new UserService() {
			@Override
			public User getUserById(UUID id) {
				assertEquals(userId, id);
				return user;
			}
		};
	}

	@Test
	void acceptsInclusiveBoundedRangeAndDoesNotQueryPastEvents() {
		assertTrue(service.upcoming("2026-11-28", "2026-12-05", 0, 25).isEmpty());

		assertEquals(List.of(publicDto()), service.upcoming("2026-12-05", "2026-12-13", 25, 50));
		assertEquals(TODAY, queriedFrom);
		assertEquals(LocalDate.of(2026, 12, 13), queriedThrough);
		assertEquals(25, queriedOffset);
		assertEquals(50, queriedLimit);

		service.upcoming(null, null, 0, 25);
		assertEquals(TODAY.plusDays(30), queriedThrough);
	}

	@Test
	void refusesInvalidCalendarRangesAndPageBounds() {
		assertThrows(BadRequestException.class, () -> service.upcoming("2026-02-31", null, 0, 25));
		assertThrows(BadRequestException.class, () -> service.upcoming("2026-12-07", "2027-01-07", 0, 25));
		assertThrows(BadRequestException.class, () -> service.upcoming("2026-12-09", "2026-12-08", 0, 25));
		assertThrows(BadRequestException.class, () -> service.upcoming(null, null, 0, 51));
		assertThrows(BadRequestException.class, () -> service.upcoming(null, null, -1, 25));
	}

	@Test
	void preservesPrivateDefaultAndDoesNotExposePrivateAttendance() {
		assertEquals(EventVisibility.PRIVATE, new Event().getVisibility());
		assertEquals(EventVisibility.PRIVATE, EventMapper.toEntity(new EventDTO(), club).getVisibility());
		EventDTO requestedPublic = new EventDTO();
		requestedPublic.setVisibility(EventVisibility.PUBLIC);
		assertEquals(EventVisibility.PUBLIC, EventMapper.toEntity(requestedPublic, club).getVisibility());
		assertThrows(NotFoundException.class, () -> service.details(eventId));
		assertThrows(NotFoundException.class, () -> service.attendance(eventId, userId));
		assertThrows(NotFoundException.class, () -> service.join(eventId, userId));
		assertTrue(event.getAttendees().isEmpty());
	}

	@Test
	void registersSignedInNonmemberWithoutAddingClubMembership() {
		event.setVisibility(EventVisibility.PUBLIC);
		assertFalse(service.attendance(eventId, userId).joined());
		assertTrue(service.join(eventId, userId).joined());
		assertTrue(service.join(eventId, userId).joined());
		assertTrue(service.attendance(eventId, userId).joined());
		assertEquals(1, event.getAttendees().size());
		assertTrue(club.getMembersList().isEmpty());

		event.setStatus(EventStatus.CANCELLED);
		assertEquals(EventStatus.CANCELLED, service.details(eventId).status());
		assertFalse(service.leave(eventId, userId).joined());
		assertFalse(service.attendance(eventId, userId).joined());
		assertFalse(service.leave(eventId, userId).joined());
	}

	@Test
	void refusesNewAttendanceForClosedOrPastEvents() {
		event.setVisibility(EventVisibility.PUBLIC);
		event.setStatus(EventStatus.CANCELLED);
		ValidationException cancelled = assertThrows(ValidationException.class, () -> service.join(eventId, userId));
		assertEquals(ClubHubErrorCode.EVENT_REGISTRATION_CLOSED, cancelled.getPayload().getErrorCode());

		event.setStatus(EventStatus.SCHEDULED);
		event.setDate(TODAY.minusDays(1));
		assertThrows(ValidationException.class, () -> service.join(eventId, userId));
		event.setDate(TODAY);
		event.setTime("11:59");
		assertThrows(ValidationException.class, () -> service.join(eventId, userId));
		assertTrue(event.getAttendees().isEmpty());
		event.setTime("12:00");
		assertTrue(service.join(eventId, userId).joined());
	}

	@Test
	void publishingRequiresAnUnambiguousHourAndMinuteAndDate() {
		assertDoesNotThrow(() -> EventService.validatePublicSchedule(EventVisibility.PRIVATE, null, null));
		assertDoesNotThrow(() -> EventService.validatePublicSchedule(EventVisibility.PUBLIC, TODAY, "12:00"));
		assertThrows(BadRequestException.class, () -> EventService.validatePublicSchedule(EventVisibility.PUBLIC, TODAY, "24:00"));
		assertThrows(BadRequestException.class, () -> EventService.validatePublicSchedule(EventVisibility.PUBLIC, TODAY, "9:30"));
		assertThrows(BadRequestException.class, () -> EventService.validatePublicSchedule(EventVisibility.PUBLIC, null, "18:30"));
	}

	@Test
	void formerGuestCanWithdrawTheirOwnReservationAndPromoteAnEligibleWaiter() {
		event.setVisibility(EventVisibility.PUBLIC);
		event.setCapacity(1);
		assertTrue(service.join(eventId, userId).joined());

		User eligible = new User();
		eligible.setId(UUID.randomUUID());
		Member member = new Member();
		member.setUser(eligible);
		club.getMembersList().add(member);
		service.attendanceService.waitlist.enqueue(event, eligible);
		event.setVisibility(EventVisibility.PRIVATE);

		assertTrue(service.attendance(eventId, userId).joined());
		assertFalse(service.leave(eventId, userId).joined());
		assertTrue(service.attendance(eventId, eligible.getId()).joined());
		assertThrows(NotFoundException.class, () -> service.attendance(eventId, userId));
	}

	@Test
	void formerEventGuestCanGiveUpOwnQueueEntryWithoutSeeingOtherQueueData() {
		event.setVisibility(EventVisibility.PUBLIC);
		event.setCapacity(1);
		User confirmed = new User();
		confirmed.setId(UUID.randomUUID());
		event.getAttendees().add(confirmed);
		assertTrue(service.join(eventId, userId).waitlisted());

		event.setVisibility(EventVisibility.PRIVATE);
		var own = service.attendance(eventId, userId);
		assertTrue(own.waitlisted());
		assertNull(own.waitlistPosition());
		assertFalse(service.leave(eventId, userId).waitlisted());
		assertTrue(event.getAttendees().contains(confirmed));
	}

	private PublicEventDTO publicDto() {
		return new PublicEventDTO(eventId, "Game night", "New players welcome.", event.getDate(), "18:30",
				"Campus", club.getId(), club.getName(), event.getStatus(), event.getVisibility());
	}
}

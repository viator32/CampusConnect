package com.clubhub.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.BadRequestException;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventVisibility;
import com.clubhub.entity.dto.EventAttendanceDTO;
import com.clubhub.entity.dto.PublicEventDTO;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ErrorPayload;
import com.clubhub.exception.NotFoundException;
import com.clubhub.repository.EventRepository;

@ApplicationScoped
public class PublicEventService {

	private static final DateTimeFormatter MINUTE_TIME = DateTimeFormatter.ofPattern("HH:mm");
	private static final int MAX_RANGE_DAYS = 31;
	private static final int MAX_LIMIT = 50;
	private static final int MAX_OFFSET = 10_000;

	@Inject
	EventRepository eventRepository;

	@Inject
	UserService userService;

	@Inject
	EventAttendanceService attendanceService;

	public List<PublicEventDTO> upcoming(String from, String through, int offset, int limit) {
		if (offset < 0 || offset > MAX_OFFSET || limit < 1 || limit > MAX_LIMIT) {
			throw new BadRequestException("offset must be 0–10000 and limit must be 1–50.");
		}
		LocalDateTime now = campusNow();
		LocalDate today = now.toLocalDate();
		LocalDate start = from == null ? today : parseDate(from);
		LocalDate end = through == null ? start.plusDays(MAX_RANGE_DAYS - 1L) : parseDate(through);
		long span = ChronoUnit.DAYS.between(start, end);
		if (span < 0 || span >= MAX_RANGE_DAYS) {
			throw new BadRequestException("Date range must be ordered and cover at most 31 days.");
		}
		if (end.isBefore(today)) {
			return List.of();
		}
		return eventRepository.findUpcomingPublic(start.isBefore(today) ? today : start, end, today,
				now.format(MINUTE_TIME), offset, limit);
	}

	public PublicEventDTO details(UUID eventId) {
		return eventRepository.findPublicDetails(eventId).orElseThrow(() -> publicEventNotFound(eventId));
	}

	@Transactional
	public EventAttendanceDTO attendance(UUID eventId, UUID actorId) {
		Event event = requireEvent(eventRepository.findById(eventId), eventId);
		EventAttendanceDTO own = attendanceService.status(event, actorId);
		if (canAccess(event, actorId)) {
			return own;
		}
		// Revoked visibility must not prevent a person from giving back their own place.
		// Do not return private event metadata or even the size/position of its queue.
		requireOwnRegistration(own, eventId);
		return new EventAttendanceDTO(own.joined(), own.waitlisted(), null);
	}

	@Transactional
	public EventAttendanceDTO join(UUID eventId, UUID actorId) {
		Event event = requireAccessible(eventRepository.findByIdForUpdate(eventId), eventId, actorId);
		return attendanceService.joinLocked(event, userService.getUserById(actorId), campusNow());
	}

	@Transactional
	public EventAttendanceDTO leave(UUID eventId, UUID actorId) {
		Event event = requireEvent(eventRepository.findByIdForUpdate(eventId), eventId);
		if (!canAccess(event, actorId)) {
			requireOwnRegistration(attendanceService.status(event, actorId), eventId);
		}
		return attendanceService.leaveLocked(event, actorId, campusNow());
	}

	private static Event requireAccessible(Event event, UUID eventId, UUID actorId) {
		Event present = requireEvent(event, eventId);
		if (!canAccess(present, actorId)) {
			throw publicEventNotFound(eventId);
		}
		return present;
	}

	private static Event requireEvent(Event event, UUID eventId) {
		if (event == null || event.getClub() == null) {
			throw publicEventNotFound(eventId);
		}
		return event;
	}

	private static boolean canAccess(Event event, UUID actorId) {
		return event.getVisibility() == EventVisibility.PUBLIC || EventAttendanceService.isClubMember(event, actorId);
	}

	private static void requireOwnRegistration(EventAttendanceDTO own, UUID eventId) {
		if (!own.joined() && !own.waitlisted()) {
			throw publicEventNotFound(eventId);
		}
	}

	private static NotFoundException publicEventNotFound(UUID eventId) {
		return new NotFoundException(ErrorPayload.builder()
				.errorCode(ClubHubErrorCode.EVENT_NOT_FOUND)
				.title("Event not found")
				.details("No public event with that identifier was found.")
				.messageParameter("eventId", eventId.toString())
				.build());
	}

	private static LocalDate parseDate(String value) {
		try {
			if (!value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) {
				throw new IllegalArgumentException("Expected a four-digit year");
			}
			LocalDate date = LocalDate.parse(value);
			if (date.getYear() < 1 || date.getYear() > 9998) {
				throw new IllegalArgumentException("Year out of supported range");
			}
			return date;
		} catch (DateTimeParseException | IllegalArgumentException exception) {
			throw new BadRequestException("Dates must be valid calendar dates in YYYY-MM-DD.");
		}
	}

	LocalDateTime campusNow() {
		return EventAttendanceService.campusNow();
	}
}

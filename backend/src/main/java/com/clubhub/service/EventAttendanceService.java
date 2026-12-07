package com.clubhub.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;
import com.clubhub.entity.EventWaitlistEntry;
import com.clubhub.entity.User;
import com.clubhub.entity.dto.EventAttendanceDTO;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ErrorPayload;
import com.clubhub.exception.ValidationException;
import com.clubhub.repository.EventWaitlistRepository;

/** Both RSVP entry points hold the same event row lock before applying attendance policy. */
@ApplicationScoped
class EventAttendanceService {
	private static final ZoneId CAMPUS_ZONE = ZoneId.of("Europe/Berlin");

	@Inject
	EventWaitlistRepository waitlist;

	EventAttendanceDTO status(Event event, UUID actorId) {
		if (hasAttendee(event, actorId)) {
			return EventAttendanceDTO.CONFIRMED;
		}
		Integer position = waitlist.position(event.getId(), actorId);
		return position == null ? EventAttendanceDTO.NOT_REGISTERED : EventAttendanceDTO.waiting(position);
	}

	EventAttendanceDTO joinLocked(Event event, User attendee, LocalDateTime now) {
		UUID actorId = attendee.getId();
		EventAttendanceDTO current = status(event, actorId);
		if (current.joined()) {
			return current;
		}
		if (!registrationsOpen(event, now)) {
			if (current.waitlisted()) {
				return current;
			}
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.EVENT_REGISTRATION_CLOSED)
					.title("Event registration closed")
					.details("Only upcoming scheduled events accept new attendees.")
					.messageParameter("eventId", event.getId().toString())
					.build());
		}

		// If anyone was already waiting, they get available seats before this request.
		promoteWhileOpen(event, now);
		if (hasAttendee(event, actorId)) {
			return EventAttendanceDTO.CONFIRMED;
		}
		if (hasSeat(event)) {
			event.getAttendees().add(attendee);
			return EventAttendanceDTO.CONFIRMED;
		}
		if (!current.waitlisted()) {
			waitlist.enqueue(event, attendee);
		}
		return status(event, actorId);
	}

	EventAttendanceDTO leaveLocked(Event event, UUID actorId, LocalDateTime now) {
		EventWaitlistEntry entry = waitlist.find(event.getId(), actorId);
		if (entry != null) {
			waitlist.remove(entry);
		}
		if (event.getAttendees().removeIf(user -> actorId.equals(user.getId()))) {
			promoteWhileOpen(event, now);
		}
		return EventAttendanceDTO.NOT_REGISTERED;
	}

	void promoteWhileOpen(Event event, LocalDateTime now) {
		if (!registrationsOpen(event, now)) {
			return;
		}
		while (hasSeat(event)) {
			EventWaitlistEntry next = waitlist.findFirst(event.getId());
			if (next == null) {
				return;
			}
			User user = next.getUser();
			waitlist.remove(next);
			if (user != null && !hasAttendee(event, user.getId())
					&& (event.getVisibility() == EventVisibility.PUBLIC || isClubMember(event, user.getId()))) {
				event.getAttendees().add(user);
			}
		}
	}

	boolean hasRegistrations(Event event) {
		return !event.getAttendees().isEmpty() || waitlist.findFirst(event.getId()) != null;
	}

	static void validateCapacity(Event event, Integer capacity) {
		if (capacity != null && (capacity <= 0 || capacity < event.getAttendees().size())) {
			throw new BadRequestException("Capacity must be positive and cannot be lower than confirmed attendance.");
		}
	}

	static boolean isClubMember(Event event, UUID actorId) {
		return event.getClub() != null && event.getClub().getMembersList().stream()
				.anyMatch(member -> member.getUser() != null && actorId.equals(member.getUser().getId()));
	}

	private static boolean hasAttendee(Event event, UUID actorId) {
		return event.getAttendees().stream().anyMatch(user -> actorId.equals(user.getId()));
	}

	private static boolean hasSeat(Event event) {
		return event.getCapacity() == null || event.getAttendees().size() < event.getCapacity();
	}

	private static boolean registrationsOpen(Event event, LocalDateTime now) {
		if (event.getStatus() != EventStatus.SCHEDULED) {
			return false;
		}
		LocalDate date = event.getDate();
		if (date == null) {
			return event.getVisibility() != EventVisibility.PUBLIC;
		}
		LocalDate today = now.toLocalDate();
		if (!date.equals(today)) {
			return date.isAfter(today);
		}

		// Older private events can have an unspecified or free-form time; only a known time can close them today.
		String time = event.getTime();
		if (time != null) {
			try {
				return !LocalTime.parse(time).isBefore(now.toLocalTime().truncatedTo(ChronoUnit.MINUTES));
			} catch (DateTimeParseException ignored) {
				// Public events require HH:mm at publish time.
			}
		}
		return event.getVisibility() != EventVisibility.PUBLIC;
	}

	static LocalDateTime campusNow() {
		return LocalDateTime.now(CAMPUS_ZONE);
	}
}

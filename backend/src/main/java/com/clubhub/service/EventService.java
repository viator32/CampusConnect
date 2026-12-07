package com.clubhub.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.BadRequestException;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventVisibility;
import com.clubhub.entity.Member;
import com.clubhub.entity.MemberRole;
import com.clubhub.entity.User;
import com.clubhub.entity.dto.EventDTO;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ErrorPayload;
import com.clubhub.exception.NotFoundException;
import com.clubhub.exception.ValidationException;
import com.clubhub.repository.EventRepository;
import com.clubhub.notice.EventNoticeService;

@ApplicationScoped
public class EventService {

	@Inject
	EventRepository eventRepository;

	@Inject
	UserService userService;

	@Inject
	EventAttendanceService attendance;

	@Inject
	EventNoticeService eventNotices;

	/**
	 * Persists a new event, setting the creation timestamp if missing.
	 *
	 * @param event
	 *     the event to save
	 */
	@Transactional
	public void save(Event event) {
		validatePublicSchedule(event.getVisibility(), event.getDate(), event.getTime());
		EventAttendanceService.validateCapacity(event, event.getCapacity());
		if (event.getCreatedAt() == null) {
			event.setCreatedAt(LocalDateTime.now());
		}
		eventRepository.save(event);
	}

	/**
	 * Retrieves an event by its identifier.
	 *
	 * @param id
	 *     the event identifier
	 * @return the requested event
	 * @throws NotFoundException
	 *     if the event does not exist
	 */
	public Event getEventById(UUID id) {
		return requireEvent(eventRepository.findById(id), id);
	}

	private Event getLockedEventById(UUID id) {
		return requireEvent(eventRepository.findByIdForUpdate(id), id);
	}

	private static Event requireEvent(Event event, UUID id) {
		if (event == null) {
			throw new NotFoundException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.EVENT_NOT_FOUND)
					.title("Event not found")
					.details("No event with id %s exists.".formatted(id))
					.messageParameter("eventId", id.toString())
					.sourcePointer("eventId")
					.build());
		}
		return event;
	}

	/**
	 * Registers a club member for a scheduled event or its waitlist if full.
	 *
	 * @param eventId
	 *     identifier of the event
	 * @param userId
	 *     identifier of the joining user
	 */
	@Transactional
	public void joinEvent(UUID eventId, UUID userId) {
		Event event = getLockedEventById(eventId);
		User user = userService.getUserById(userId);
		boolean isMember = event.getClub().getMembersList().stream()
				.anyMatch(m -> m.getUser() != null && m.getUser().getId().equals(userId));
		if (!isMember) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.USER_NOT_MEMBER_OF_CLUB)
					.title("User not a member")
					.details("User must be a member of the club to join events.")
					.messageParameter("eventId", eventId.toString())
					.messageParameter("userId", userId.toString())
					.build());
		}
		attendance.joinLocked(event, user, EventAttendanceService.campusNow());
	}

	/**
	 * Removes a user from an event's attendee list if they belong to the club.
	 *
	 * @param eventId
	 *     identifier of the event
	 * @param userId
	 *     identifier of the leaving user
	 */
	@Transactional
	public void leaveEvent(UUID eventId, UUID userId) {
		Event event = getLockedEventById(eventId);
		userService.getUserById(userId);
		boolean isMember = event.getClub().getMembersList().stream()
				.anyMatch(m -> m.getUser() != null && m.getUser().getId().equals(userId));
		if (!isMember) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.USER_NOT_MEMBER_OF_CLUB)
					.title("User not a member")
					.details("User must be a member of the club to leave events.")
					.messageParameter("eventId", eventId.toString())
					.messageParameter("userId", userId.toString())
					.build());
		}
		attendance.leaveLocked(event, userId, EventAttendanceService.campusNow());
	}

	/**
	 * Retrieves a paginated feed of events for a user.
	 *
	 * @param userId
	 *     identifier of the user
	 * @param offset
	 *     starting index
	 * @param limit
	 *     maximum number of events
	 * @return list of events for the user's feed
	 */
	public List<Event> getFeedForUser(UUID userId, int offset, int limit) {
		userService.getUserById(userId);
		return eventRepository.findFeedForUser(userId, offset, limit);
	}

	/**
	 * Retrieves events for a specific club with pagination.
	 *
	 * @param clubId
	 *     identifier of the club
	 * @param offset
	 *     starting index
	 * @param limit
	 *     maximum number of events
	 * @return list of events for the club
	 */
	public List<Event> getEventsForClub(UUID clubId, int offset, int limit) {
		return eventRepository.findByClub(clubId, offset, limit);
	}

	/**
	 * Updates an event's details if the user has the required role.
	 *
	 * @param clubId
	 *     club owning the event
	 * @param eventId
	 *     identifier of the event to update
	 * @param dto
	 *     updated event data
	 * @param userId
	 *     identifier of the acting user
	 */
	@Transactional
	public void updateEvent(UUID clubId, UUID eventId, EventDTO dto, UUID userId) {
		Event event = eventRepository.findByIdForUpdate(eventId);
		if (event == null || event.getClub() == null || !event.getClub().getId().equals(clubId)) {
			throw new NotFoundException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.EVENT_NOT_FOUND)
					.title("Event not found")
					.details("No event %s for club %s found.".formatted(eventId, clubId))
					.messageParameter("eventId", eventId.toString())
					.messageParameter("clubId", clubId.toString())
					.build());
		}
		Member membership = event.getClub().getMembersList().stream()
				.filter(m -> m.getUser() != null && m.getUser().getId().equals(userId))
				.findFirst().orElse(null);
		if (membership == null) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.USER_NOT_MEMBER_OF_CLUB)
					.title("User not a member")
					.details("User must be a member of the club to update events.")
					.messageParameter("eventId", eventId.toString())
					.messageParameter("userId", userId.toString())
					.build());
		}
		if (membership.getRole() == MemberRole.MEMBER) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.INSUFFICIENT_PERMISSIONS)
					.title("Insufficient permissions")
					.details("User lacks permission to update events.")
					.messageParameter("eventId", eventId.toString())
					.messageParameter("userId", userId.toString())
					.build());
		}
		EventVisibility visibility = dto.getVisibility() != null ? dto.getVisibility() : event.getVisibility();
		validatePublicSchedule(visibility, dto.getDate(), dto.getTime());
		if (dto.isCapacitySpecified()) {
			EventAttendanceService.validateCapacity(event, dto.getCapacity());
		}
		var previousStatus = event.getStatus();
		LocalDate previousDate = event.getDate();
		String previousTime = event.getTime();
		String previousLocation = event.getLocation();
		event.setTitle(dto.getTitle());
		event.setDescription(dto.getDescription());
		event.setDate(dto.getDate());
		event.setTime(dto.getTime());
		event.setLocation(dto.getLocation());
		event.setStatus(dto.getStatus() != null ? dto.getStatus() : event.getStatus());
		event.setVisibility(visibility);
		if (dto.isCapacitySpecified()) {
			event.setCapacity(dto.getCapacity());
			attendance.promoteWhileOpen(event, EventAttendanceService.campusNow());
		}
		eventRepository.update(event);
		eventNotices.enqueueChanges(event, previousStatus, previousDate, previousTime, previousLocation, userId);
	}

	static void validatePublicSchedule(EventVisibility visibility, LocalDate date, String time) {
		if (visibility != EventVisibility.PUBLIC) {
			return;
		}
		if (date != null && date.getYear() >= 1 && date.getYear() <= 9998
				&& time != null && time.matches("[0-9]{2}:[0-9]{2}")) {
			try {
				LocalTime.parse(time);
				return;
			} catch (DateTimeParseException ignored) {
				// Return a stable field expectation, rather than a parser error.
			}
		}
		throw new BadRequestException("Public events need a date and a valid time in HH:mm format.");
	}

	/**
	 * Deletes an event if the acting user has sufficient permissions.
	 *
	 * @param clubId
	 *     club owning the event
	 * @param eventId
	 *     identifier of the event to delete
	 * @param userId
	 *     identifier of the acting user
	 */
	@Transactional
	public void deleteEvent(UUID clubId, UUID eventId, UUID userId) {
		Event event = getLockedEventById(eventId);
		if (event.getClub() == null || !event.getClub().getId().equals(clubId)) {
			throw new NotFoundException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.EVENT_NOT_FOUND)
					.title("Event not found")
					.details("No event %s for club %s found.".formatted(eventId, clubId))
					.messageParameter("eventId", eventId.toString())
					.messageParameter("clubId", clubId.toString())
					.build());
		}
		Member membership = event.getClub().getMembersList().stream()
				.filter(m -> m.getUser() != null && m.getUser().getId().equals(userId))
				.findFirst().orElse(null);
		if (membership == null) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.USER_NOT_MEMBER_OF_CLUB)
					.title("User not a member")
					.details("User must be a member of the club to delete events.")
					.messageParameter("eventId", eventId.toString())
					.messageParameter("userId", userId.toString())
					.build());
		}
		if (membership.getRole() == MemberRole.MEMBER) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.INSUFFICIENT_PERMISSIONS)
					.title("Insufficient permissions")
					.details("User lacks permission to delete events.")
					.messageParameter("eventId", eventId.toString())
					.messageParameter("userId", userId.toString())
					.build());
		}
		if (attendance.hasRegistrations(event) || eventRepository.hasRecordedCheckIns(eventId)) {
			throw new ValidationException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.EVENT_HAS_REGISTRATIONS)
					.title("Event has attendance records")
					.details("Cancel the event instead to preserve its attendance history and notify current registrants.")
					.build());
		}
		event.getClub().getEvents().remove(event);
		eventRepository.delete(eventId);
	}
}

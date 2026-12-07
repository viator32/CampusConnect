package com.clubhub.service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.clubhub.entity.Event;
import com.clubhub.entity.EventWaitlistEntry;
import com.clubhub.entity.User;
import com.clubhub.repository.EventWaitlistRepository;

final class TestWaitlistRepository extends EventWaitlistRepository {

	private final List<EventWaitlistEntry> queue = new ArrayList<>();

	static EventAttendanceService service() {
		EventAttendanceService service = new EventAttendanceService();
		service.waitlist = new TestWaitlistRepository();
		return service;
	}

	@Override
	public void enqueue(Event event, User user) {
		queue.add(new EventWaitlistEntry(event, user));
	}

	@Override
	public EventWaitlistEntry find(UUID eventId, UUID actorId) {
		return queueFor(eventId).stream().filter(entry -> actorId.equals(entry.getUser().getId()))
				.findFirst().orElse(null);
	}

	@Override
	public Integer position(UUID eventId, UUID actorId) {
		EventWaitlistEntry entry = find(eventId, actorId);
		return entry == null ? null : queueFor(eventId).indexOf(entry) + 1;
	}

	@Override
	public EventWaitlistEntry findFirst(UUID eventId) {
		return queueFor(eventId).stream().findFirst().orElse(null);
	}

	@Override
	public void remove(EventWaitlistEntry entry) {
		queue.remove(entry);
	}

	private List<EventWaitlistEntry> queueFor(UUID eventId) {
		return queue.stream().filter(entry -> eventId.equals(entry.getEvent().getId())).toList();
	}
}

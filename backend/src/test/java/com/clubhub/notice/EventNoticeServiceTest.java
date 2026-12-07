package com.clubhub.notice;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;

class EventNoticeServiceTest {
    private static final LocalDate DATE = LocalDate.of(2027, 1, 23);
    private static final String ROOM = "Room A";

    private Event event(EventStatus status, LocalDate date, String time, String room) {
        Event event = new Event();
        event.setStatus(status);
        event.setDate(date);
        event.setTime(time);
        event.setLocation(room);
        return event;
    }

    @Test
    void distinguishesActualRescheduleFromNoOp() {
        assertNull(EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", ROOM,
                event(EventStatus.SCHEDULED, DATE, "09:00", " Room A ")));
        assertEquals(EventNotice.Kind.RESCHEDULED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", ROOM,
                        event(EventStatus.SCHEDULED, DATE, "12:00", ROOM)));
        assertEquals(EventNotice.Kind.RESCHEDULED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", ROOM,
                        event(EventStatus.SCHEDULED, DATE.plusDays(1), "09:00", "Room B")));
    }

    @Test
    void detectsRoomChangeIncludingRemovingARoom() {
        assertEquals(EventNotice.Kind.LOCATION_CHANGED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", ROOM,
                        event(EventStatus.SCHEDULED, DATE, "09:00", "Room B")));
        assertEquals(EventNotice.Kind.LOCATION_CHANGED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", ROOM,
                        event(EventStatus.SCHEDULED, DATE, "09:00", null)));
        assertNull(EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", null,
                event(EventStatus.SCHEDULED, DATE, "09:00", "  ")));
    }

    @Test
    void cancellationWinsOverDateChangeButIsNotRepeated() {
        Event cancelled = event(EventStatus.CANCELLED, DATE.plusDays(1), "12:00", "Room B");
        assertEquals(EventNotice.Kind.CANCELLED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", ROOM, cancelled));
        assertNull(EventNoticeService.changeKind(EventStatus.CANCELLED, DATE, "09:00", ROOM, cancelled));
    }

    @Test
    void redactedInboxItemRetainsOnlyOwnNoticeAndReservationLink() {
        EventNotice notice = new EventNotice();
        notice.id = UUID.randomUUID();
        notice.eventId = UUID.randomUUID();
        notice.kind = EventNotice.Kind.LOCATION_CHANGED;
        notice.createdAt = Instant.parse("2026-12-07T10:00:00Z");
        notice.eventTitle = "Club practice";
        notice.eventDate = DATE;
        notice.eventTime = "10:00";
        notice.eventLocation = ROOM;
        EventNotice.View redacted = notice.toView(null, null);
        assertEquals(notice.eventId, redacted.eventId());
        assertEquals("Your event registration", redacted.title());
        assertNull(redacted.clubId());
        assertNull(redacted.publicEvent());
        assertNull(redacted.location());
        assertNull(redacted.time());
        assertNull(redacted.date());

        UUID club = UUID.randomUUID();
        EventNotice.View visible = notice.toView(club, Boolean.FALSE);
        assertEquals(club, visible.clubId());
        assertEquals(Boolean.FALSE, visible.publicEvent());
        assertEquals(ROOM, visible.location());
        assertEquals(DATE, visible.date());
    }
}

package com.clubhub.notice;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;

class EventNoticeServiceTest {
    private static final LocalDate DATE = LocalDate.of(2027, 1, 23);

    private Event event(EventStatus status, LocalDate date, String time) {
        Event event = new Event();
        event.setStatus(status);
        event.setDate(date);
        event.setTime(time);
        return event;
    }

    @Test
    void distinguishesActualRescheduleFromNoOp() {
        assertNull(EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00",
                event(EventStatus.SCHEDULED, DATE, "09:00")));
        assertEquals(EventNotice.Kind.RESCHEDULED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00",
                        event(EventStatus.SCHEDULED, DATE, "12:00")));
        assertEquals(EventNotice.Kind.RESCHEDULED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00",
                        event(EventStatus.SCHEDULED, DATE.plusDays(1), "09:00")));
    }

    @Test
    void cancellationWinsOverDateChangeButIsNotRepeated() {
        Event cancelled = event(EventStatus.CANCELLED, DATE.plusDays(1), "12:00");
        assertEquals(EventNotice.Kind.CANCELLED,
                EventNoticeService.changeKind(EventStatus.SCHEDULED, DATE, "09:00", cancelled));
        assertNull(EventNoticeService.changeKind(EventStatus.CANCELLED, DATE, "09:00", cancelled));
    }
}

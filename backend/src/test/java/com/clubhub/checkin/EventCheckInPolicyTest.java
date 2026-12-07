package com.clubhub.checkin;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ForbiddenException;

import com.clubhub.entity.Club;
import com.clubhub.entity.Event;
import com.clubhub.entity.EventStatus;
import com.clubhub.entity.Member;
import com.clubhub.entity.MemberRole;
import com.clubhub.entity.User;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class EventCheckInPolicyTest {
    @Test
    void previouslyCheckedInAttendeeStillCountsAfterWithdrawingRsvp() {
        var roster = EventCheckInService.countRoster(List.of(
                new EventCheckInService.Attendee(UUID.randomUUID(), "Former RSVP", Instant.EPOCH, false),
                new EventCheckInService.Attendee(UUID.randomUUID(), "Current RSVP", null, true)));
        assertEquals(1, roster.confirmedCount());
        assertEquals(1, roster.checkedInCount());
        assertEquals(2, roster.attendees().size());
    }

    @Test
    void organizersAreScopedToClubMembershipAndRole() {
        var event = new Event();
        event.setClub(new Club());
        var member = new Member();
        var user = new User();
        var actor = UUID.randomUUID();
        user.setId(actor);
        member.setUser(user);
        event.getClub().getMembersList().add(member);
        member.setRole(MemberRole.MEMBER);
        assertThrows(ForbiddenException.class, () -> EventCheckInService.requireOrganizer(event, actor));
        member.setRole(MemberRole.MODERATOR);
        assertDoesNotThrow(() -> EventCheckInService.requireOrganizer(event, actor));
        assertThrows(ForbiddenException.class, () -> EventCheckInService.requireOrganizer(event, UUID.randomUUID()));
    }

    @Test
    void requiresConfirmedAttendanceAndAnOpenEvent() {
        var event = new Event();
        var user = new User();
        var id = UUID.randomUUID();
        user.setId(id);
        assertThrows(ForbiddenException.class, () -> EventCheckInService.requireConfirmed(event, id));
        event.getAttendees().add(user);
        assertDoesNotThrow(() -> EventCheckInService.requireConfirmed(event, id));
        assertDoesNotThrow(() -> EventCheckInService.requireOpen(event));
        event.setStatus(EventStatus.CANCELLED);
        assertThrows(BadRequestException.class, () -> EventCheckInService.requireOpen(event));
    }
}

package com.clubhub.resource;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;
import com.clubhub.entity.dto.EventAttendanceDTO;
import com.clubhub.entity.dto.PublicEventDTO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

class PublicEventRepresentationTest {

	private final ObjectMapper json = new ObjectMapper().findAndRegisterModules();

	@Test
	void publicDtoHasOnlyExpectedCalendarAndClubFields() {
		JsonNode dto = json.valueToTree(new PublicEventDTO(UUID.randomUUID(), "Game night", "Open to newcomers",
				LocalDate.of(2026, 12, 9), "18:00", "Campus", UUID.randomUUID(), "Board Games",
				EventStatus.SCHEDULED, EventVisibility.PUBLIC));
		Set<String> fields = new HashSet<>();
		dto.fieldNames().forEachRemaining(fields::add);

		assertEquals(Set.of("id", "title", "description", "date", "time", "location", "clubId", "clubName",
				"status", "visibility"), fields);
	}

	@Test
	void attendeeRepresentationIsOnlyTheViewersOwnJoinStatus() {
		JsonNode status = json.valueToTree(EventAttendanceDTO.waiting(2));
		Set<String> fields = new HashSet<>();
		status.fieldNames().forEachRemaining(fields::add);
		assertEquals(Set.of("joined", "waitlisted", "waitlistPosition"), fields);
		assertEquals(2, status.get("waitlistPosition").asInt());
	}
}

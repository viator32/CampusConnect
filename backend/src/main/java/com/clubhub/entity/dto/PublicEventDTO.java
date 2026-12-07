package com.clubhub.entity.dto;

import java.time.LocalDate;
import java.util.UUID;

import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;

/** Public, directory-safe event fields only; deliberately no roster, contact data or viewer state. */
public record PublicEventDTO(UUID id, String title, String description, LocalDate date, String time,
		String location, UUID clubId, String clubName, EventStatus status, EventVisibility visibility) {
}

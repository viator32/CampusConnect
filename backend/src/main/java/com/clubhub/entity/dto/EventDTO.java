package com.clubhub.entity.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import com.clubhub.entity.EventStatus;
import com.clubhub.entity.EventVisibility;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSetter;

import lombok.AccessLevel;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Data
@NoArgsConstructor
public class EventDTO {
	private UUID id;
	private String title;
	private String description;
	private LocalDate date;
	private String time;
	private String location;
	private LocalDateTime createdAt;
	private EventStatus status;
	private EventVisibility visibility;
	private Integer capacity;
	@JsonIgnore
	@Setter(AccessLevel.NONE)
	private boolean capacitySpecified;
	private UUID clubId;
	private int attendeesCount;
	private List<AuthorDTO> attendees;
	private ClubDTO club;

	@JsonSetter("capacity")
	public void setCapacity(Integer capacity) {
		this.capacity = capacity;
		this.capacitySpecified = true;
	}
}

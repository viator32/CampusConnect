package com.clubhub.entity.dto;

import java.util.UUID;

import com.clubhub.entity.Preference;
import com.clubhub.entity.Subject;
import com.clubhub.service.ObjectStorageService;

/** Read projection for catalog rows; no collections are materialized. */
public record ClubCatalogEntry(UUID id, String name, String description, String category,
		Subject subject, Preference interest, String location, String avatarBucket, String avatarObject,
		boolean joined, int members, int eventsCount, int postsCount) {

	public ClubDTO toDTO() {
		ClubDTO dto = new ClubDTO();
		dto.setId(id);
		dto.setName(name);
		dto.setDescription(description);
		dto.setCategory(category);
		dto.setSubject(subject);
		dto.setInterest(interest);
		dto.setLocation(location);
		dto.setAvatar(ObjectStorageService.url(avatarBucket, avatarObject));
		dto.setJoined(joined);
		dto.setMembers(members);
		dto.setEventsCount(eventsCount);
		dto.setPostsCount(postsCount);
		return dto;
	}
}

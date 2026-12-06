package com.clubhub.entity.dto;

import java.util.Set;
import java.util.UUID;

import com.clubhub.entity.Preference;
import com.clubhub.entity.Subject;
import com.clubhub.entity.User;
import com.clubhub.service.ObjectStorageService;

/** Profile fields intentionally visible to other signed-in members. */
public record PublicProfileDTO(
		UUID id,
		String username,
		String avatar,
		String description,
		Subject subject,
		Set<Preference> preferences) {

	public static PublicProfileDTO from(User user) {
		return new PublicProfileDTO(
				user.getId(),
				user.getUsername(),
				ObjectStorageService.url(user.getAvatarBucket(), user.getAvatarObject()),
				user.getDescription(),
				user.getSubject() == null ? Subject.NONE : user.getSubject(),
				user.getPreferences() == null ? Set.of() : Set.copyOf(user.getPreferences()));
	}
}

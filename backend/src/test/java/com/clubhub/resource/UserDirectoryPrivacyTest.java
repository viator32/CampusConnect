package com.clubhub.resource;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.clubhub.entity.Preference;
import com.clubhub.entity.Subject;
import com.clubhub.entity.User;
import com.clubhub.service.UserService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class UserDirectoryPrivacyTest {
	private final ObjectMapper json = new ObjectMapper();
	private final UserResourceImpl resource = new UserResourceImpl();
	private final User sample = new User();

	@BeforeEach
	void setUp() {
		sample.setId(UUID.randomUUID());
		sample.setUsername("Campus Example");
		sample.setEmail("private@example.invalid");
		sample.setPasswordHash("synthetic-not-a-password");
		sample.setDescription("Board game enthusiast");
		sample.setSubject(Subject.COMPUTER_SCIENCE);
		sample.setPreferences(Set.of(Preference.GAMING));
		resource.userService = new UserService() {
			@Override
			public List<User> getAllUsers() {
				return List.of(sample);
			}

			@Override
			public User getUserById(UUID id) {
				assertEquals(sample.getId(), id);
				return sample;
			}
		};
	}

	@Test
	void directoryResponseOnlyContainsIdentityBasics() {
		JsonNode entry = json.valueToTree(resource.getAll().get(0));
		assertEquals(Set.of("id", "username", "avatar"), fields(entry));
		assertEquals("Campus Example", entry.path("username").asText());
	}

	@Test
	void memberProfilePreservesPublicFieldsOnly() {
		JsonNode profile = json.valueToTree(resource.getById(sample.getId()));
		assertEquals(Set.of("id", "username", "avatar", "description", "subject", "preferences"), fields(profile));
		assertEquals(sample.getId().toString(), profile.path("id").asText());
		assertEquals("Board game enthusiast", profile.path("description").asText());
		assertEquals("COMPUTER_SCIENCE", profile.path("subject").asText());
		assertEquals("GAMING", profile.path("preferences").get(0).asText());
	}

	private Set<String> fields(JsonNode node) {
		Set<String> fields = new HashSet<>();
		node.fieldNames().forEachRemaining(fields::add);
		return fields;
	}
}

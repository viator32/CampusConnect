package com.clubhub.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.UUID;

import org.junit.jupiter.api.Test;

class AuthFilterPublicEventPathTest {

	@Test
	void onlyCalendarAndDetailReadsArePublic() {
		String event = UUID.randomUUID().toString();
		assertTrue(AuthFilter.isPublicPath("GET", "api/public/events"));
		assertTrue(AuthFilter.isPublicPath("GET", "/api/public/events/" + event));
		assertFalse(AuthFilter.isPublicPath("POST", "/api/public/events"));
		assertFalse(AuthFilter.isPublicPath("DELETE", "/api/public/events/" + event));
		assertFalse(AuthFilter.isPublicPath("GET", "/api/public/events/" + event + "/attendees"));
		assertFalse(AuthFilter.isPublicPath("GET", "/api/events/" + event));
		assertFalse(AuthFilter.isPublicPath("GET", "/api/events/" + event + "/attendance"));
		assertFalse(AuthFilter.isPublicPath("POST", "/api/events/" + event + "/attendance"));
		assertFalse(AuthFilter.isPublicPath("DELETE", "/api/events/" + event + "/attendance"));
	}
}

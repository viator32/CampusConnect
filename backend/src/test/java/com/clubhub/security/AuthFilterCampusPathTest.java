package com.clubhub.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class AuthFilterCampusPathTest {

	@Test
	void onlyExactCampusGetIsPublic() {
		assertTrue(AuthFilter.isPublicPath("GET", "api/campus-config"));
		assertTrue(AuthFilter.isPublicPath("GET", "/api/campus-config"));
		assertFalse(AuthFilter.isPublicPath("POST", "/api/campus-config"));
		assertFalse(AuthFilter.isPublicPath("GET", "/api/campus-config/details"));
		assertFalse(AuthFilter.isPublicPath("GET", "/api/clubs"));
		assertTrue(AuthFilter.isPublicPath("POST", "/api/auth/login"));
		assertTrue(AuthFilter.isPublicPath("POST", "api/auth/register"));
		assertTrue(AuthFilter.isPublicPath("POST", "/api/auth/refresh"));
		assertTrue(AuthFilter.isPublicPath("POST", "/api/auth/logout"));
	}
}

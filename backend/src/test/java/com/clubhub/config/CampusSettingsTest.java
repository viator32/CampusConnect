package com.clubhub.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

class CampusSettingsTest {

	@Test
	void acceptsExactInstitutionalDomainsAndPreservesTheLocalPart() {
		var campus = new CampusSettings("Northbridge Connect", " Northbridge University ", "Northbridge",
				" STUDENTS.Northbridge.example,staff.northbridge.example, students.northbridge.example ", "#2563EB");
		assertEquals(List.of("students.northbridge.example", "staff.northbridge.example"),
				campus.publicMetadata().emailDomains());
		assertEquals("Northbridge University", campus.publicMetadata().universityName());
		assertEquals("#2563EB", campus.publicMetadata().primaryColor());
		assertEquals("Case.Sensitive@students.northbridge.example",
				CampusSettings.normalizeEmailDomain(" Case.Sensitive@STUDENTS.NORTHBRIDGE.EXAMPLE "));
		assertTrue(campus.allowsEmail(" Case.Sensitive@STUDENTS.NORTHBRIDGE.EXAMPLE "));
		assertTrue(campus.allowsEmail("staff@staff.northbridge.example"));
		assertFalse(campus.allowsEmail("student@northbridge.example"));
		assertFalse(campus.allowsEmail("student@cs.students.northbridge.example"));
		assertFalse(campus.allowsEmail("student@study.thws.de"));
		assertFalse(campus.allowsEmail("not an address"));
		assertFalse(campus.allowsEmail(".student@students.northbridge.example"));
	}

	@Test
	void keepsTheThwsDomainWhenConfiguredWithTheDefaultValues() {
		var campus = new CampusSettings("CampusConnect", "Technische Hochschule Würzburg-Schweinfurt",
				"THWS", "study.thws.de", "#EA580C");
		assertTrue(campus.allowsEmail("Student@study.thws.de"));
		assertFalse(campus.allowsEmail("Student@thws.de"));
		assertEquals("THWS", campus.publicMetadata().campusLabel());
	}

	@Test
	void rejectsInvalidConfigAtStartup() {
		assertThrows(IllegalArgumentException.class,
				() -> new CampusSettings("Connect", "University", "Campus", "@university.example", "#2563EB"));
		assertThrows(IllegalArgumentException.class,
				() -> new CampusSettings("Connect", "University", "Campus", "university.example,", "#2563EB"));
		assertThrows(IllegalArgumentException.class,
				() -> new CampusSettings("Connect", "University", "Campus", "university.example", "blue"));
		assertThrows(IllegalArgumentException.class,
				() -> new CampusSettings("", "University", "Campus", "university.example", "#2563EB"));
	}
}

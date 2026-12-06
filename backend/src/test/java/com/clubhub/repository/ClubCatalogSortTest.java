package com.clubhub.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ClubCatalogSortTest {

	@ParameterizedTest
	@CsvSource({
			"members_desc, c.members DESC",
			"members_asc, c.members ASC",
			"name_asc, LOWER(c.name) ASC",
			"name_desc, LOWER(c.name) DESC"
	})
	void orderHasUniqueTieBreaker(String input, String expression) {
		assertEquals(" ORDER BY " + expression + ", c.id ASC", ClubCatalogSort.fromParameter(input).orderBy());
	}

	@Test
	void defaultAndUnknownSort() {
		assertEquals(ClubCatalogSort.MEMBERS_DESC, ClubCatalogSort.fromParameter(null));
		assertThrows(IllegalArgumentException.class, () -> ClubCatalogSort.fromParameter("updated_at"));
	}
}

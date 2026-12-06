package com.clubhub.repository;

/** Fixed catalog orderings; UUID uniquely breaks ties across pages. */
public enum ClubCatalogSort {
	MEMBERS_DESC("c.members DESC"),
	MEMBERS_ASC("c.members ASC"),
	NAME_ASC("LOWER(c.name) ASC"),
	NAME_DESC("LOWER(c.name) DESC");

	private final String expression;

	ClubCatalogSort(String expression) {
		this.expression = expression;
	}

	public static ClubCatalogSort fromParameter(String sort) {
		if (sort == null) return MEMBERS_DESC;
		return switch (sort) {
			case "members_desc" -> MEMBERS_DESC;
			case "members_asc" -> MEMBERS_ASC;
			case "name_asc" -> NAME_ASC;
			case "name_desc" -> NAME_DESC;
			default -> throw new IllegalArgumentException("Invalid club sort");
		};
	}

	String orderBy() {
		return " ORDER BY " + expression + ", c.id ASC";
	}
}

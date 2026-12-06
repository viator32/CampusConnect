package com.clubhub.config;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import io.quarkus.runtime.Startup;

/** Canonical configuration for one deployment. Only the PublicMetadata record is serialized. */
@Startup
@ApplicationScoped
public class CampusSettings {
	private static final Pattern DOMAIN = Pattern.compile(
			"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+");
	private static final Pattern EMAIL_LOCAL = Pattern.compile(
			"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}");
	private final PublicMetadata metadata;

	@Inject
	public CampusSettings(
			@ConfigProperty(name = "campus.platform-name") String platformName,
			@ConfigProperty(name = "campus.university-name") String universityName,
			@ConfigProperty(name = "campus.label") String campusLabel,
			@ConfigProperty(name = "campus.email-domains") String emailDomains,
			@ConfigProperty(name = "campus.primary-color") String primaryColor) {
		List<String> domains = Arrays.stream(emailDomains.split(",", -1))
				.map(value -> value.trim().toLowerCase(Locale.ROOT))
				.distinct()
				.toList();
		if (domains.size() > 25 || domains.stream().anyMatch(value ->
				value.length() > 253 || !DOMAIN.matcher(value).matches())) {
			throw new IllegalArgumentException("Invalid campus.email-domains: use 1–25 comma-separated DNS domains");
		}
		String color = primaryColor.trim();
		if (!color.matches("#[0-9a-fA-F]{6}")) {
			throw new IllegalArgumentException("Invalid campus.primary-color: expected #RRGGBB");
		}
		metadata = new PublicMetadata(label(platformName, "platform-name"), label(universityName, "university-name"),
				label(campusLabel, "label"), domains, color);
	}

	public PublicMetadata publicMetadata() {
		return metadata;
	}

	private static String label(String value, String property) {
		String trimmed = value.trim();
		if (trimmed.isEmpty() || trimmed.length() > 120 || trimmed.codePoints().anyMatch(Character::isISOControl)) {
			throw new IllegalArgumentException("Invalid campus." + property + ": expected 1–120 display characters");
		}
		return trimmed;
	}

	public boolean allowsEmail(String rawEmail) {
		String email = normalizeEmailDomain(rawEmail);
		if (email == null || email.length() > 254) return false;
		int at = email.indexOf('@');
		if (at < 1 || at != email.lastIndexOf('@')) return false;
		String local = email.substring(0, at);
		return EMAIL_LOCAL.matcher(local).matches() && !local.startsWith(".") && !local.endsWith(".")
				&& !local.contains("..") && metadata.emailDomains().contains(email.substring(at + 1));
	}

	/** Preserve the case-sensitive local part (including accounts created before CampusSettings). */
	public static String normalizeEmailDomain(String rawEmail) {
		if (rawEmail == null) return null;
		String email = rawEmail.trim();
		int at = email.lastIndexOf('@');
		return at < 0 ? email : email.substring(0, at + 1)
				+ email.substring(at + 1).toLowerCase(Locale.ROOT);
	}

	public record PublicMetadata(String platformName, String universityName, String campusLabel,
			List<String> emailDomains, String primaryColor) {}
}

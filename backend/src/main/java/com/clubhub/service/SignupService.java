package com.clubhub.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.regex.Pattern;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import com.clubhub.config.CampusSettings;
import com.clubhub.entity.User;
import com.clubhub.entity.dto.RegisterDTO;
import com.clubhub.entity.mapper.UserMapper;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ErrorPayload;
import com.clubhub.exception.ValidationException;

@ApplicationScoped
public class SignupService {
	private static final Pattern INVITATION_CODE = Pattern.compile("[0-9a-f]{64}");

	@Inject CampusSettings campusSettings;
	@Inject UserService users;
	@Inject SignupInvitationRepository invitations;

	@Transactional
	public User createAccount(RegisterDTO request) {
		String email = request == null ? null : CampusSettings.normalizeEmailDomain(request.getEmail());
		if (!campusSettings.allowsEmail(email)) {
			throw invalid("email", "Use an institutional email address allowed by this campus.");
		}
		String name = request.getUsername() == null ? "" : request.getUsername().strip();
		if (name.isEmpty() || name.length() > 100 || name.codePoints().anyMatch(Character::isISOControl)) {
			throw invalid("username", "Enter a display name between 1 and 100 characters.");
		}
		String password = request.getPassword();
		if (password == null || password.length() > 1024 || password.codePointCount(0, password.length()) < 15) {
			throw invalid("password", "Use a passphrase with at least 15 characters, up to 1024 UTF-16 units.");
		}

		String code = request.getInvitationCode() == null ? "" : request.getInvitationCode().trim();
		if (!INVITATION_CODE.matcher(code).matches() || !invitations.claim(hashCode(code), email)) {
			throw invalid("invitationCode", "Enter a valid, unused invitation code issued for this email address.");
		}
		if (users.getUserByEmail(email) != null) {
			throw invalid("invitationCode", "Registration could not be completed. Contact the pilot organizer.");
		}

		User user = UserMapper.toEntity(request);
		user.setEmail(email);
		user.setUsername(name);
		users.createUser(user, password);
		return user;
	}

	static String hashCode(String code) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
					.digest(code.getBytes(StandardCharsets.US_ASCII)));
		} catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("Invitation hashing unavailable", ex);
		}
	}

	private static ValidationException invalid(String field, String details) {
		return new ValidationException(ErrorPayload.builder()
				.errorCode(ClubHubErrorCode.INVALID_CREDENTIALS)
				.title("Registration unavailable")
				.details(details)
				.sourcePointer(field)
				.build());
	}
}

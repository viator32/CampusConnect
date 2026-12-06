package com.clubhub.service;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.Objects;

import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** Password storage format and the legacy verifier used during migration. */
final class PasswordHasher {
	private static final String VERSION = "pbkdf2-sha256-v1";
	private static final int ITERATIONS = 600_000;
	private static final int SALT_BYTES = 16;
	private static final int KEY_BYTES = 32;
	private static final int SALT_TEXT_LENGTH = 22;
	private static final int KEY_TEXT_LENGTH = 43;
	private static final String PREFIX = VERSION + "$" + ITERATIONS + "$";
	private static final int LEGACY_LENGTH = 44;
	private static final byte[] TIMING_SALT = new byte[SALT_BYTES];
	private static final SecureRandom RANDOM = new SecureRandom();
	private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
	private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

	enum Match { INVALID, CURRENT, LEGACY }

	private PasswordHasher() {
	}

	static String encode(String password, String pepper) {
		Objects.requireNonNull(password, "password");
		byte[] salt = new byte[SALT_BYTES];
		RANDOM.nextBytes(salt);
		byte[] derived = derive(password, pepper, salt);
		try {
			return PREFIX + ENCODER.encodeToString(salt) + "$" + ENCODER.encodeToString(derived);
		} finally {
			Arrays.fill(derived, (byte) 0);
		}
	}

	static Match verify(String password, String pepper, String encoded) {
		if (password == null || encoded == null) {
			return reject(password, pepper);
		}
		if (encoded.length() == LEGACY_LENGTH && !encoded.contains("$")) {
			byte[] expected;
			try {
				expected = Base64.getDecoder().decode(encoded);
			} catch (IllegalArgumentException ex) {
				return reject(password, pepper);
			}
			byte[] legacy = legacyDigest(password, pepper);
			try {
				return expected.length == KEY_BYTES
						&& Base64.getEncoder().encodeToString(expected).equals(encoded)
						&& MessageDigest.isEqual(legacy, expected) ? Match.LEGACY : reject(password, pepper);
			} finally {
				Arrays.fill(legacy, (byte) 0);
				Arrays.fill(expected, (byte) 0);
			}
		}

		// v1 accepts only its exact parameters; future work factors get a new format version.
		int split = PREFIX.length() + SALT_TEXT_LENGTH;
		if (encoded.length() != split + 1 + KEY_TEXT_LENGTH || !encoded.startsWith(PREFIX)
				|| encoded.charAt(split) != '$') {
			return reject(password, pepper);
		}
		String saltText = encoded.substring(PREFIX.length(), split);
		String keyText = encoded.substring(split + 1);
		byte[] salt;
		byte[] expected;
		try {
			salt = DECODER.decode(saltText);
			expected = DECODER.decode(keyText);
		} catch (IllegalArgumentException ex) {
			return reject(password, pepper);
		}
		if (salt.length != SALT_BYTES || expected.length != KEY_BYTES
				|| !ENCODER.encodeToString(salt).equals(saltText)
				|| !ENCODER.encodeToString(expected).equals(keyText)) {
			return reject(password, pepper);
		}
		byte[] derived = derive(password, pepper, salt);
		try {
			return MessageDigest.isEqual(derived, expected) ? Match.CURRENT : Match.INVALID;
		} finally {
			Arrays.fill(derived, (byte) 0);
			Arrays.fill(expected, (byte) 0);
		}
	}

	private static Match reject(String password, String pepper) {
		// Avoid a fast path for an unknown account or an invalid legacy password.
		if (password != null) {
			Arrays.fill(derive(password, pepper, TIMING_SALT), (byte) 0);
		}
		return Match.INVALID;
	}

	private static byte[] derive(String password, String pepper, byte[] salt) {
		byte[] pepperBytes = pepper.getBytes(StandardCharsets.UTF_8);
		byte[] passwordBytes = password.getBytes(StandardCharsets.UTF_8);
		try {
			Mac prehash = Mac.getInstance("HmacSHA256");
			prehash.init(new SecretKeySpec(pepperBytes, "HmacSHA256"));
			byte[] prehashed = prehash.doFinal(passwordBytes);
			char[] material = ENCODER.encodeToString(prehashed).toCharArray();
			try {
				var spec = new PBEKeySpec(material, salt, ITERATIONS, KEY_BYTES * 8);
				try {
					return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
				} finally {
					spec.clearPassword();
				}
			} finally {
				Arrays.fill(material, '\0');
				Arrays.fill(prehashed, (byte) 0);
			}
		} catch (GeneralSecurityException ex) {
			throw new IllegalStateException("Password hashing is unavailable", ex);
		} finally {
			Arrays.fill(passwordBytes, (byte) 0);
			Arrays.fill(pepperBytes, (byte) 0);
		}
	}

	private static byte[] legacyDigest(String password, String pepper) {
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			byte[] material = (password + pepper).getBytes(StandardCharsets.UTF_8);
			try {
				return digest.digest(material);
			} finally {
				Arrays.fill(material, (byte) 0);
			}
		} catch (GeneralSecurityException ex) {
			throw new IllegalStateException("Legacy password verification is unavailable", ex);
		}
	}
}

package com.clubhub.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;

import com.clubhub.entity.User;
import com.clubhub.exception.UnauthorizedException;
import com.clubhub.repository.UserRepository;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PasswordHasherTest {
	private static final String PEPPER = "synthetic-pepper-not-used-in-deployment";
	private static final String PASSWORD = "university café example passphrase";

	@Test
	void equalPasswordsHaveUniqueSaltAndRequireTheConfiguredPepper() {
		String first = PasswordHasher.encode(PASSWORD, PEPPER);
		String second = PasswordHasher.encode(PASSWORD, PEPPER);
		assertNotEquals(first, second);
		assertTrue(first.startsWith("pbkdf2-sha256-v1$600000$"));
		assertEquals(PasswordHasher.Match.CURRENT, PasswordHasher.verify(PASSWORD, PEPPER, first));
		assertEquals(PasswordHasher.Match.INVALID, PasswordHasher.verify("different", PEPPER, first));
		assertEquals(PasswordHasher.Match.INVALID, PasswordHasher.verify(PASSWORD, "different pepper", first));
	}

	@Test
	void acceptsExactLegacyFormatAndRejectsUnsupportedEncodings() throws Exception {
		String legacy = legacyHash();
		assertEquals(PasswordHasher.Match.LEGACY, PasswordHasher.verify(PASSWORD, PEPPER, legacy));
		assertEquals(PasswordHasher.Match.INVALID, PasswordHasher.verify("different", PEPPER, legacy));
		String current = PasswordHasher.encode(PASSWORD, PEPPER);
		assertEquals(PasswordHasher.Match.INVALID,
				PasswordHasher.verify(PASSWORD, PEPPER, current.replace("600000", "700000")));
		assertEquals(PasswordHasher.Match.INVALID,
				PasswordHasher.verify(PASSWORD, PEPPER, current.substring(0, current.length() - 1)));
	}

	@Test
	void validLegacySignInMigratesAndSubsequentSignInDoesNotRewriteIt() throws Exception {
		var repo = new FakeUserRepository(legacyHash());
		var service = service(repo);
		assertSame(repo.user, service.authenticate("student@example.test", PASSWORD));
		assertEquals(PasswordHasher.Match.CURRENT, PasswordHasher.verify(PASSWORD, PEPPER, repo.user.getPasswordHash()));
		assertSame(repo.user, service.authenticate("student@example.test", PASSWORD));
		assertEquals(1, repo.updates);
	}

	@Test
	void legacySignInDoesNotOverwriteAConcurrentPasswordChange() throws Exception {
		var repo = new FakeUserRepository(legacyHash());
		repo.compareAndSetSucceeds = false;
		var service = service(repo);
		assertThrows(UnauthorizedException.class, () -> service.authenticate("student@example.test", PASSWORD));
		assertEquals(legacyHash(), repo.user.getPasswordHash());
		assertEquals(1, repo.updates);
	}

	@Test
	void invalidCredentialsDoNotMigrateAndPasswordChangeUsesTheNewFormat() throws Exception {
		var repo = new FakeUserRepository(legacyHash());
		var service = service(repo);
		assertThrows(UnauthorizedException.class, () -> service.authenticate("student@example.test", "different"));
		assertEquals(0, repo.updates);
		service.changePassword(repo.user.getId(), PASSWORD, "new passphrase");
		assertEquals(PasswordHasher.Match.CURRENT,
				PasswordHasher.verify("new passphrase", PEPPER, repo.user.getPasswordHash()));
	}

	private static UserService service(FakeUserRepository repo) {
		var service = new UserService();
		service.userRepository = repo;
		service.pepper = PEPPER;
		return service;
	}

	private static String legacyHash() throws Exception {
		return Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256")
				.digest((PASSWORD + PEPPER).getBytes(StandardCharsets.UTF_8)));
	}

	private static class FakeUserRepository extends UserRepository {
		final User user = new User();
		int updates;
		boolean compareAndSetSucceeds = true;

		FakeUserRepository(String hash) {
			user.setId(UUID.randomUUID());
			user.setPasswordHash(hash);
		}

		@Override
		public User findByEmail(String email) {
			return user;
		}

		@Override
		public User findById(UUID id) {
			return user;
		}

		@Override
		public User update(User updated) {
			return updated;
		}

		@Override
		public boolean replacePasswordHash(UUID id, String previousHash, String newHash) {
			assertEquals(user.getId(), id);
			assertEquals(user.getPasswordHash(), previousHash);
			updates++;
			if (compareAndSetSucceeds) {
				user.setPasswordHash(newHash);
			}
			return compareAndSetSucceeds;
		}
	}
}

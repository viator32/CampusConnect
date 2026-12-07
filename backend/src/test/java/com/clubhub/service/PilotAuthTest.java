package com.clubhub.service;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import jakarta.ws.rs.WebApplicationException;

import com.clubhub.config.CampusSettings;
import com.clubhub.entity.User;
import com.clubhub.entity.dto.RegisterDTO;
import com.clubhub.exception.ValidationException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PilotAuthTest {
	private static final String CODE = "ab".repeat(32);
	private static final String EMAIL = "Alice@students.example.edu";

	@Test
	void acceptsEmailBoundInvitationOnceAndNormalizesDomain() {
		var fixture = new Fixture();
		User created = fixture.signup.createAccount(request("Alice@STUDENTS.EXAMPLE.EDU", CODE));
		assertEquals(EMAIL, created.getEmail());
		assertTrue(fixture.consumed);
		assertEquals(1, fixture.accountsCreated);
		assertThrows(ValidationException.class, () -> fixture.signup.createAccount(request(EMAIL, CODE)));
		assertEquals(1, fixture.accountsCreated);
	}

	@Test
	void rejectsMissingInvitationAndMismatchedEmailWithoutCreatingAccount() {
		var fixture = new Fixture();
		assertThrows(ValidationException.class, () -> fixture.signup.createAccount(request(EMAIL, null)));
		assertThrows(ValidationException.class, () -> fixture.signup.createAccount(request("Bob@students.example.edu", CODE)));
		assertEquals(0, fixture.accountsCreated);
		assertFalse(fixture.consumed);
	}

	@Test
	void resetsBudgetAndKeepsLoginAndSignupSeparate() {
		AtomicLong time = new AtomicLong();
		var throttle = new AuthThrottle(time::get);
		for (int i = 0; i < 8; i++) throttle.acquire(AuthThrottle.Action.LOGIN, EMAIL);
		var limited = assertThrows(WebApplicationException.class,
				() -> throttle.acquire(AuthThrottle.Action.LOGIN, "alice@students.example.edu"));
		assertEquals(429, limited.getResponse().getStatus());
		assertEquals("60", limited.getResponse().getHeaderString("Retry-After"));
		throttle.acquire(AuthThrottle.Action.SIGNUP, EMAIL);
		time.set(TimeUnit.MINUTES.toNanos(1));
		throttle.acquire(AuthThrottle.Action.LOGIN, EMAIL);
	}

	@Test
	void differentAccountsShareTheOverallSignupBudget() {
		AtomicLong time = new AtomicLong();
		var throttle = new AuthThrottle(time::get);
		for (int i = 0; i < 30; i++) throttle.acquire(AuthThrottle.Action.SIGNUP, "student" + i + "@example.edu");
		assertThrows(WebApplicationException.class,
				() -> throttle.acquire(AuthThrottle.Action.SIGNUP, EMAIL));
	}

	private static RegisterDTO request(String email, String code) {
		var request = new RegisterDTO();
		request.setEmail(email);
		request.setUsername("Alice");
		request.setPassword("a unique example passphrase");
		request.setInvitationCode(code);
		return request;
	}

	private static class Fixture {
		final SignupService signup = new SignupService();
		int accountsCreated;
		boolean consumed;

		Fixture() {
			signup.campusSettings = new CampusSettings("Example", "Example University", "Campus",
					"students.example.edu", "#183234");
			signup.invitations = new SignupInvitationRepository() {
				@Override
				public boolean claim(String hash, String email) {
					if (consumed || !EMAIL.equals(email) || !SignupService.hashCode(CODE).equals(hash)) return false;
					consumed = true;
					return true;
				}
			};
			signup.users = new UserService() {
				@Override public User getUserByEmail(String email) { return null; }
				@Override public void createUser(User user, String password) { accountsCreated++; }
			};
		}
	}
}

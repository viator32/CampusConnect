package com.clubhub.service;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.Semaphore;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import com.clubhub.config.CampusSettings;

/** Bounded, per-instance protection for costly password operations. */
@ApplicationScoped
public class AuthThrottle {
	private static final long WINDOW = TimeUnit.MINUTES.toNanos(1);

	public enum Action {
		LOGIN(8, 120), SIGNUP(4, 30);

		final int accountLimit;
		final int overallLimit;
		Action(int accountLimit, int overallLimit) {
			this.accountLimit = accountLimit;
			this.overallLimit = overallLimit;
		}
	}

	private static class Counter {
		long start;
		int overall;
		final Map<String, Integer> byAccount = new HashMap<>();
		Counter(long start) { this.start = start; }
	}

	private final LongSupplier time;
	private final Counter login;
	private final Counter signup;
	private final Semaphore passwordWork = new Semaphore(4);

	public AuthThrottle() {
		this(System::nanoTime);
	}

	AuthThrottle(LongSupplier time) {
		this.time = time;
		login = new Counter(time.getAsLong());
		signup = new Counter(time.getAsLong());
	}

	public <T> T execute(Action action, String email, Supplier<T> work) {
		if (!passwordWork.tryAcquire()) {
			throw limited(1);
		}
		try {
			acquire(action, email);
			return work.get();
		} finally {
			passwordWork.release();
		}
	}

	synchronized void acquire(Action action, String rawEmail) {
		Counter counter = action == Action.LOGIN ? login : signup;
		long now = time.getAsLong();
		long elapsed = now - counter.start;
		if (elapsed >= WINDOW) {
			counter.start = now;
			counter.overall = 0;
			counter.byAccount.clear();
			elapsed = 0;
		}
		String email = rawEmail == null || rawEmail.length() > 254 ? ""
				: CampusSettings.normalizeEmailDomain(rawEmail).toLowerCase(Locale.ROOT);
		int count = counter.byAccount.getOrDefault(email, 0);
		if (counter.overall >= action.overallLimit || count >= action.accountLimit) {
			throw limited(TimeUnit.NANOSECONDS.toSeconds(WINDOW - elapsed - 1) + 1);
		}
		counter.overall++;
		counter.byAccount.put(email, count + 1);
	}

	private static WebApplicationException limited(long retryAfter) {
		return new WebApplicationException(Response.status(429).header("Retry-After", retryAfter)
				.type(MediaType.APPLICATION_JSON_TYPE)
				.entity(Map.of("title", "Too many attempts", "details", "Please wait before trying again."))
				.build());
	}
}

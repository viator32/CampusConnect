package com.clubhub.exception;

import jakarta.ws.rs.core.Response.Status;

/** Indicates an authenticated request is not permitted to change a resource. */
public class ForbiddenException extends ClubHubException {

	public ForbiddenException(ErrorPayload payload) {
		super(payload);
	}

	@Override
	public Status getStatus() {
		return Status.FORBIDDEN;
	}
}

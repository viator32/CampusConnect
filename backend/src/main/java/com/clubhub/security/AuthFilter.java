package com.clubhub.security;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.annotation.Priority;
import jakarta.inject.Inject;
import jakarta.ws.rs.HttpMethod;
import jakarta.ws.rs.Priorities;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;

import com.clubhub.service.AuthService;

@Provider
@Priority(Priorities.AUTHENTICATION)
public class AuthFilter implements ContainerRequestFilter {
	private static final Pattern PUBLIC_EVENT_DETAIL = Pattern.compile(
			"api/public/events/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

	@Inject
	AuthService authService;

	static boolean isPublicPath(String method, String path) {
		String resource = path.startsWith("/") ? path.substring(1) : path;
		if (HttpMethod.GET.equals(method) && ("api/campus-config".equals(resource)
				|| "api/public/events".equals(resource) || PUBLIC_EVENT_DETAIL.matcher(resource).matches())) return true;
		// These existing endpoints authenticate via credentials or their own token flow.
		return HttpMethod.POST.equals(method) && switch (resource) {
			case "api/auth/register", "api/auth/login", "api/auth/refresh", "api/auth/logout" -> true;
			default -> false;
		};
	}

	@Override
	public void filter(ContainerRequestContext requestContext) throws IOException {
		String path = requestContext.getUriInfo().getPath();
		if (isPublicPath(requestContext.getMethod(), path)) {
			return;
		}
		String header = requestContext.getHeaderString(HttpHeaders.AUTHORIZATION);
		if (header != null && header.startsWith("Bearer ")) {
			String token = header.substring(7);
			UUID userId = authService.validateToken(token);
			if (userId != null) {
				requestContext.setProperty("userId", userId);
				return;
			}
		}
		requestContext.abortWith(Response.status(Response.Status.UNAUTHORIZED).build());
	}
}

package com.clubhub.resource;

import java.util.UUID;

import jakarta.inject.Inject;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotAuthorizedException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import com.clubhub.entity.dto.EventAttendanceDTO;
import com.clubhub.service.PublicEventService;

@Path("/api/events/{eventId}/attendance")
@Produces(MediaType.APPLICATION_JSON)
public class PublicEventAttendanceResource {

	@Inject
	PublicEventService events;

	@GET
	public Response get(@PathParam("eventId") UUID eventId, @Context ContainerRequestContext context) {
		return response(events.attendance(eventId, actor(context)));
	}

	@POST
	public Response join(@PathParam("eventId") UUID eventId, @Context ContainerRequestContext context) {
		return response(events.join(eventId, actor(context)));
	}

	@DELETE
	public Response leave(@PathParam("eventId") UUID eventId, @Context ContainerRequestContext context) {
		return response(events.leave(eventId, actor(context)));
	}

	private static UUID actor(ContainerRequestContext context) {
		if (context.getProperty("userId") instanceof UUID actorId) {
			return actorId;
		}
		throw new NotAuthorizedException("Bearer");
	}

	private static Response response(EventAttendanceDTO attendance) {
		return Response.ok(attendance).header(HttpHeaders.CACHE_CONTROL, "no-store").build();
	}
}

package com.clubhub.resource;

import java.util.UUID;

import jakarta.inject.Inject;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import com.clubhub.service.PublicEventService;

@Path("/api/public/events")
@Produces(MediaType.APPLICATION_JSON)
public class PublicEventResource {

	@Inject
	PublicEventService events;

	@GET
	public Response upcoming(@QueryParam("from") String from, @QueryParam("through") String through,
			@QueryParam("offset") @DefaultValue("0") int offset,
			@QueryParam("limit") @DefaultValue("25") int limit) {
		return Response.ok(events.upcoming(from, through, offset, limit))
				.header(HttpHeaders.CACHE_CONTROL, "no-store").build();
	}

	@GET
	@Path("/{eventId}")
	public Response details(@PathParam("eventId") UUID eventId) {
		return Response.ok(events.details(eventId)).header(HttpHeaders.CACHE_CONTROL, "no-store").build();
	}
}

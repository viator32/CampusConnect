package com.clubhub.checkin;

import java.util.UUID;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.*;

@Path("/api/events/{eventId}/check-in")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class EventCheckInResource {
    @Inject EventCheckInService checkIn;

    public record CodeInput(String code) {}
    public record ManualInput(Boolean checkedIn) {}

    @GET
    @Path("/organizer")
    public Response roster(@PathParam("eventId") UUID eventId, @Context ContainerRequestContext context) {
        return reply(checkIn.organizerRoster(eventId, actor(context)));
    }

    @POST
    @Path("/challenge")
    public Response issue(@PathParam("eventId") UUID eventId, @Context ContainerRequestContext context) {
        return reply(checkIn.issue(eventId, actor(context)));
    }

    @POST
    @Path("/self")
    public Response self(@PathParam("eventId") UUID eventId, CodeInput input, @Context ContainerRequestContext context) {
        return reply(checkIn.self(eventId, actor(context), input == null ? null : input.code()));
    }

    @PUT
    @Path("/organizer/{userId}")
    public Response manual(@PathParam("eventId") UUID eventId, @PathParam("userId") UUID userId,
            ManualInput input, @Context ContainerRequestContext context) {
        if (input == null || input.checkedIn() == null) throw new BadRequestException("Specify checkedIn.");
        return reply(checkIn.manual(eventId, actor(context), userId, input.checkedIn()));
    }

    private static UUID actor(ContainerRequestContext context) {
        if (context.getProperty("userId") instanceof UUID id) return id;
        throw new NotAuthorizedException("Bearer");
    }

    private static Response reply(Object body) {
        return Response.ok(body).header(HttpHeaders.CACHE_CONTROL, "no-store").build();
    }
}

package com.clubhub.notice;

import java.util.UUID;
import java.util.Map;

import jakarta.inject.Inject;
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

@Path("/api/notifications")
@Produces(MediaType.APPLICATION_JSON)
public class EventNoticeResource {

    @Inject EventNoticeService notices;

    @GET
    public Response list(@Context ContainerRequestContext context) {
        return Response.ok(notices.list(recipient(context))).header(HttpHeaders.CACHE_CONTROL, "no-store").build();
    }

    @GET
    @Path("/unread")
    public Response unread(@Context ContainerRequestContext context) {
        return Response.ok(Map.of("hasUnread", notices.hasUnread(recipient(context))))
            .header(HttpHeaders.CACHE_CONTROL, "no-store").build();
    }

    @POST
    @Path("/{noticeId}/read")
    public Response markRead(@PathParam("noticeId") UUID noticeId, @Context ContainerRequestContext context) {
        notices.markRead(recipient(context), noticeId);
        return Response.noContent().header(HttpHeaders.CACHE_CONTROL, "no-store").build();
    }

    private static UUID recipient(ContainerRequestContext context) {
        if (context.getProperty("userId") instanceof UUID id) return id;
        throw new NotAuthorizedException("Bearer");
    }
}

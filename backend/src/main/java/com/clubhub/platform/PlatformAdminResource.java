package com.clubhub.platform;

import java.util.List;
import java.util.UUID;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotAuthorizedException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;

@Path("/api/platform-admin")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class PlatformAdminResource {
    @Inject PlatformAccess access;
    @Inject PlatformModeration moderation;

    public record Capabilities(boolean platformAdministrator) {}

    @GET @Path("/capabilities")
    public Capabilities capabilities(@Context ContainerRequestContext context) {
        return new Capabilities(access.isAdministrator(actor(context)));
    }

    @GET @Path("/queue")
    public List<PlatformModeration.QueuedReport> queue(@Context ContainerRequestContext context) {
        return moderation.queue(actor(context));
    }

    @GET @Path("/journal")
    public List<PlatformModeration.AuditEntry> journal(@Context ContainerRequestContext context) {
        return moderation.journal(actor(context));
    }

    @GET @Path("/queue/{id}/content")
    public PlatformModeration.Preview preview(@Context ContainerRequestContext context, @PathParam("id") UUID id) {
        return moderation.preview(actor(context), id);
    }

    @POST @Path("/queue/{id}/decision")
    public PlatformModeration.AuditEntry decide(@Context ContainerRequestContext context, @PathParam("id") UUID id,
            PlatformModeration.DecisionInput input) {
        return moderation.decide(actor(context), id, input);
    }

    static UUID actor(ContainerRequestContext context) {
        if (context.getProperty("userId") instanceof UUID actor) return actor;
        throw new NotAuthorizedException("Bearer");
    }
}

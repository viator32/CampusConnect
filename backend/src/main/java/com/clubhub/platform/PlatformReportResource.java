package com.clubhub.platform;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@Path("/api/platform-reports")
@Consumes(MediaType.APPLICATION_JSON)
public class PlatformReportResource {
    @Inject PlatformModeration moderation;

    @POST
    public Response submit(@Context ContainerRequestContext context, PlatformModeration.Submission input) {
        moderation.submit(PlatformAdminResource.actor(context), input);
        return Response.noContent().build();
    }
}

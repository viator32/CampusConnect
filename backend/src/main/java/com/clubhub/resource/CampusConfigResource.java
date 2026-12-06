package com.clubhub.resource;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

import com.clubhub.config.CampusSettings;
import com.clubhub.config.CampusSettings.PublicMetadata;

/** Public display and signup metadata; never exposes environment/config objects. */
@Path("/api/campus-config")
@Produces(MediaType.APPLICATION_JSON)
public class CampusConfigResource {

	@Inject
	CampusSettings campusSettings;

	@GET
	public PublicMetadata get() {
		return campusSettings.publicMetadata();
	}
}

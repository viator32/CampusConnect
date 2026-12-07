package com.clubhub.platform;

import java.util.Arrays;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotAuthorizedException;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/** Platform powers are not derived from club membership or profile fields. */
@ApplicationScoped
public class PlatformAccess {
    private final Set<UUID> administrators;

    @Inject
    public PlatformAccess(@ConfigProperty(name = "clubhub.platform.admin-user-ids") Optional<String> value) {
        try {
            administrators = Arrays.stream(value.orElse("").split(","))
                    .map(String::strip).filter(s -> !s.isEmpty()).map(PlatformAccess::parseCanonicalAccountId)
                    .collect(Collectors.toUnmodifiableSet());
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("Platform admin configuration must contain only user UUIDs.", ex);
        }
    }

    private static UUID parseCanonicalAccountId(String value) {
        UUID id = UUID.fromString(value);
        if (!id.toString().equalsIgnoreCase(value)) throw new IllegalArgumentException("Expected a complete UUID.");
        return id;
    }

    public boolean isAdministrator(UUID actor) {
        return actor != null && administrators.contains(actor);
    }

    public void requireAdministrator(UUID actor) {
        if (actor == null) throw new NotAuthorizedException("Bearer");
        if (!isAdministrator(actor)) throw new ForbiddenException("Platform administrator access required.");
    }
}

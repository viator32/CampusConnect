package com.clubhub.platform;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Optional;
import java.util.UUID;

import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotAuthorizedException;
import org.junit.jupiter.api.Test;

class PlatformAccessTest {
    private static final UUID ADMIN = UUID.fromString("123e4567-e89b-12d3-a456-426614174000");
    private static final UUID STUDENT = UUID.fromString("123e4567-e89b-12d3-a456-426614174001");

    @Test
    void defaultsToNoPlatformAdministrators() {
        PlatformAccess access = new PlatformAccess(Optional.empty());
        assertFalse(access.isAdministrator(ADMIN));
        assertFalse(access.isAdministrator(null));
        assertThrows(ForbiddenException.class, () -> access.requireAdministrator(ADMIN));
        assertThrows(NotAuthorizedException.class, () -> access.requireAdministrator(null));
    }

    @Test
    void grantsOnlyTheConfiguredAccount() {
        PlatformAccess access = new PlatformAccess(Optional.of("  " + ADMIN + "  "));
        assertTrue(access.isAdministrator(ADMIN));
        assertDoesNotThrow(() -> access.requireAdministrator(ADMIN));
        assertFalse(access.isAdministrator(STUDENT));
    }

    @Test
    void rejectsMalformedOperatorConfiguration() {
        assertThrows(IllegalStateException.class, () -> new PlatformAccess(Optional.of("student@example.edu")));
    }

    @Test
    void boundsAndNormalizesReasons() {
        assertEquals("Reason for reviewing", PlatformModeration.reason("  Reason for reviewing "));
        assertThrows(BadRequestException.class, () -> PlatformModeration.reason("  "));
        assertThrows(BadRequestException.class, () -> PlatformModeration.reason("a".repeat(1001)));
    }
}

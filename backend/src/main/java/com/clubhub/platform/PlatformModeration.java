package com.clubhub.platform;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.NotAuthorizedException;
import jakarta.ws.rs.NotFoundException;

import com.clubhub.entity.Club;
import com.clubhub.entity.ForumThread;
import com.clubhub.entity.Post;

@ApplicationScoped
public class PlatformModeration {
    public enum TargetType { POST, THREAD }
    public enum Decision { RESOLVED, DISMISSED }
    public record Submission(TargetType targetType, UUID targetId, String reason) {}
    public record DecisionInput(Decision decision, String reason) {}
    public record QueuedReport(UUID id, String targetType, UUID targetId, UUID clubId, String reason, Instant createdAt) {}
    public record Preview(String excerpt) {}
    public record AuditEntry(UUID reportId, UUID actorId, String decision, String reason, Instant actedAt) {}

    @Inject EntityManager em;
    @Inject PlatformAccess access;

    @Transactional
    public void submit(UUID actor, Submission input) {
        if (actor == null) throw new NotAuthorizedException("Bearer");
        if (input == null || input.targetType() == null || input.targetId() == null) {
            throw new BadRequestException("Choose a post or thread and supply its ID.");
        }
        String reason = reason(input.reason());
        Club club = switch (input.targetType()) {
            case POST -> {
                Post post = em.find(Post.class, input.targetId());
                yield post == null ? null : post.getClub();
            }
            case THREAD -> {
                ForumThread thread = em.find(ForumThread.class, input.targetId());
                yield thread == null ? null : thread.getClub();
            }
        };
        if (club == null || em.createNativeQuery("SELECT 1 FROM member WHERE club_id = :club AND user_id = :actor")
                .setParameter("club", club.getId()).setParameter("actor", actor).setMaxResults(1).getResultList().isEmpty()) {
            throw new NotFoundException("That item is not available for reporting.");
        }
        em.createNativeQuery("""
                INSERT INTO platform_report (id, reporter_id, target_type, target_id, club_id, reason, created_at)
                VALUES (:id, :actor, :kind, :target, :club, :reason, CURRENT_TIMESTAMP)
                ON CONFLICT (reporter_id, target_type, target_id) DO NOTHING
                """).setParameter("id", UUID.randomUUID()).setParameter("actor", actor)
                .setParameter("kind", input.targetType().name()).setParameter("target", input.targetId())
                .setParameter("club", club.getId()).setParameter("reason", reason).executeUpdate();
    }

    public List<QueuedReport> queue(UUID actor) {
        access.requireAdministrator(actor);
        return em.createQuery("""
                SELECT r FROM PlatformReport r
                 WHERE NOT EXISTS (SELECT a.reportId FROM ModerationAction a WHERE a.reportId = r.id)
                 ORDER BY r.createdAt ASC, r.id ASC
                """, PlatformReport.class).setMaxResults(50).getResultList().stream()
                .map(r -> new QueuedReport(r.id, r.targetType, r.targetId, r.clubId, r.reason, r.createdAt)).toList();
    }

    public List<AuditEntry> journal(UUID actor) {
        access.requireAdministrator(actor);
        return em.createQuery("""
                SELECT a FROM ModerationAction a ORDER BY a.actedAt DESC, a.reportId DESC
                """, ModerationAction.class).setMaxResults(50).getResultList().stream().map(PlatformModeration::audit).toList();
    }

    public Preview preview(UUID actor, UUID reportId) {
        access.requireAdministrator(actor);
        PlatformReport report = em.find(PlatformReport.class, reportId);
        if (report == null) throw new NotFoundException("Report not found.");
        String text = switch (TargetType.valueOf(report.targetType)) {
            case POST -> {
                Post post = em.find(Post.class, report.targetId);
                yield post == null || post.getClub() == null || !report.clubId.equals(post.getClub().getId())
                        ? null : post.getContent();
            }
            case THREAD -> {
                ForumThread thread = em.find(ForumThread.class, report.targetId);
                yield thread == null || thread.getClub() == null || !report.clubId.equals(thread.getClub().getId())
                        ? null : thread.getContent();
            }
        };
        return new Preview(text == null ? null : text.substring(0, text.offsetByCodePoints(0,
                Math.min(1200, text.codePointCount(0, text.length())))));
    }

    @Transactional
    public AuditEntry decide(UUID actor, UUID reportId, DecisionInput input) {
        access.requireAdministrator(actor);
        if (input == null || input.decision() == null) throw new BadRequestException("Choose a decision.");
        String reason = reason(input.reason());
        if (em.find(PlatformReport.class, reportId, LockModeType.PESSIMISTIC_WRITE) == null) {
            throw new NotFoundException("Report not found.");
        }
        if (em.find(ModerationAction.class, reportId) != null) {
            throw new ClientErrorException("This report already has a decision.", 409);
        }
        ModerationAction action = new ModerationAction();
        action.reportId = reportId;
        action.actorId = actor;
        action.reason = reason;
        action.decision = input.decision().name();
        action.actedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        em.persist(action);
        return audit(action);
    }

    static String reason(String text) {
        if (text == null || text.isBlank() || text.length() > 1000) {
            throw new BadRequestException("Enter a reason of 1–1,000 characters.");
        }
        return text.strip();
    }

    private static AuditEntry audit(ModerationAction a) {
        return new AuditEntry(a.reportId, a.actorId, a.decision, a.reason, a.actedAt);
    }
}

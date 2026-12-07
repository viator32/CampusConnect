import { clientApi } from '../../../services/api';

export type TargetType = 'POST' | 'THREAD';
export type Decision = 'RESOLVED' | 'DISMISSED';
export type QueuedReport = { id: string; targetType: TargetType; targetId: string; clubId: string; reason: string; createdAt: string };
export type AuditEntry = { reportId: string; actorId: string; decision: Decision; reason: string; actedAt: string };

export const platformModeration = {
  capabilities: (signal: AbortSignal) =>
    clientApi.request<{ platformAdministrator: boolean }>('/platform-admin/capabilities', { signal, cache: 'no-store' }),
  queue: (signal: AbortSignal) =>
    clientApi.request<QueuedReport[]>('/platform-admin/queue', { signal, cache: 'no-store' }),
  journal: (signal: AbortSignal) =>
    clientApi.request<AuditEntry[]>('/platform-admin/journal', { signal, cache: 'no-store' }),
  preview: (id: string, signal: AbortSignal) =>
    clientApi.request<{ excerpt: string | null }>('/platform-admin/queue/' + encodeURIComponent(id) + '/content', { signal, cache: 'no-store' }),
  submit: (targetType: TargetType, targetId: string, reason: string) =>
    clientApi.request<void>('/platform-reports', { method: 'POST', body: JSON.stringify({ targetType, targetId, reason }) }),
  decide: (id: string, decision: Decision, reason: string) =>
    clientApi.request<AuditEntry>('/platform-admin/queue/' + encodeURIComponent(id) + '/decision', { method: 'POST', body: JSON.stringify({ decision, reason }) }),
};

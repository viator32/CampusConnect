import { ApiError, clientApi } from '../../services/api';
import type { PublicEvent } from './types';

export const EVENT_PAGE_SIZE = 25;

async function getPublic<T>(path: string, signal?: AbortSignal): Promise<T> {
  const result = await fetch(clientApi.baseUrl + '/public/events' + path, {
    signal,
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  });
  if (!result.ok) throw new ApiError(result.status, result.statusText);
  return result.json() as Promise<T>;
}

export function listPublicEvents(from: string, through: string, offset: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ from, through, offset: String(offset), limit: String(EVENT_PAGE_SIZE) });
  return getPublic<PublicEvent[]>('?' + params, signal);
}

export function getPublicEvent(id: string, signal?: AbortSignal) {
  return getPublic<PublicEvent>('/' + encodeURIComponent(id), signal);
}

export type EventAttendance =
  | { kind: 'confirmed' }
  | { kind: 'waiting'; position: number }
  | { kind: 'unregistered' };

export async function getAttendanceState(
  id: string,
  method: 'GET' | 'POST' | 'DELETE',
  signal?: AbortSignal,
): Promise<EventAttendance> {
  const result = await clientApi.request<{
    joined: boolean; waitlisted: boolean; waitlistPosition: number | null;
  }>('/events/' + encodeURIComponent(id) + '/attendance', { method, signal });
  if (result?.joined === true && result.waitlisted === false && result.waitlistPosition === null) {
    return { kind: 'confirmed' };
  }
  if (result?.joined === false && result.waitlisted === true
      && typeof result.waitlistPosition === 'number' && Number.isInteger(result.waitlistPosition)
      && result.waitlistPosition > 0) {
    return { kind: 'waiting', position: result.waitlistPosition };
  }
  if (result?.joined === false && result.waitlisted === false && result.waitlistPosition === null) {
    return { kind: 'unregistered' };
  }
  throw new Error('Invalid event attendance response');
}

/** The unavailable-event route deliberately does not reveal the queue position. */
export async function getOwnAttendanceWithoutDetails(
  id: string, method: 'GET' | 'DELETE', signal?: AbortSignal,
): Promise<'confirmed' | 'waiting' | 'unregistered'> {
  const result = await clientApi.request<{ joined: boolean; waitlisted: boolean }>(
    '/events/' + encodeURIComponent(id) + '/attendance', { method, signal },
  );
  if (result?.joined === true && result.waitlisted === false) return 'confirmed';
  if (result?.joined === false && result.waitlisted === true) return 'waiting';
  if (result?.joined === false && result.waitlisted === false) return 'unregistered';
  throw new Error('Invalid event attendance response');
}

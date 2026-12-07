import { clientApi } from '../../services/api/ClientApi';

export type CheckIn = { checkedInAt: string };
export type CheckInAttendee = { userId: string; username: string; registered: boolean; checkedInAt: string | null };
export type CheckInRoster = { confirmedCount: number; checkedInCount: number; attendees: CheckInAttendee[] };
export type Challenge = { code: string; expiresAt: string };

export const checkInPath = (eventId: string) => `/check-in/${encodeURIComponent(eventId)}`;
const apiPath = (eventId: string) => `/events/${encodeURIComponent(eventId)}/check-in`;

/** The code lives in the fragment so it is not included in the initial HTTP URL. */
export function checkInLink(origin: string, eventId: string, code: string) {
  const url = new URL(checkInPath(eventId), origin);
  url.hash = new URLSearchParams({ code }).toString();
  return url.href;
}

export const getCheckInRoster = (eventId: string) =>
  clientApi.request<CheckInRoster>(`${apiPath(eventId)}/organizer`, { cache: 'no-store' });

export const issueCheckInChallenge = (eventId: string) =>
  clientApi.request<Challenge>(`${apiPath(eventId)}/challenge`, { method: 'POST' });

export const confirmSelfCheckIn = (eventId: string, code: string) =>
  clientApi.request<CheckIn>(`${apiPath(eventId)}/self`, { method: 'POST', body: JSON.stringify({ code }) });

export const setAttendeeCheckIn = (eventId: string, userId: string, checkedIn: boolean) =>
  clientApi.request<CheckInRoster>(`${apiPath(eventId)}/organizer/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body: JSON.stringify({ checkedIn }),
  });

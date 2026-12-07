import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import Avatar from '../../../components/Avatar';
import Button from '../../../components/Button';
import { getAttendanceState, type EventAttendance } from '../../public-events/api';
import { campusNow } from '../../public-events/display';
import { feedService, type FeedEventItem } from '../services/FeedService';

function registrationIsClosed(event: FeedEventItem, now = new Date()) {
  if (event.status !== 'SCHEDULED') return true;
  const campus = campusNow(now);
  if (!event.date) return event.visibility === 'PUBLIC';
  if (event.date !== campus.date) return event.date < campus.date;
  if (!event.time || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(event.time)) {
    return event.visibility === 'PUBLIC';
  }
  return event.time.slice(0, 5) < campus.time.slice(0, 5);
}

export default function FeedEventCard({ event, viewerId }: { event: FeedEventItem; viewerId?: string }) {
  const [summary, setSummary] = useState(event);
  const [attendance, setAttendance] = useState<EventAttendance>();
  const [pending, setPending] = useState<'check' | 'submit'>();
  const [error, setError] = useState('');
  const [staleCount, setStaleCount] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    setAttendance(undefined);
    if (viewerId) void updateAttendance('GET');
    return () => {
      request.current?.abort();
      request.current = undefined;
    };
  }, [event.id, viewerId]);

  async function updateAttendance(method: 'GET' | 'POST' | 'DELETE') {
    if (request.current) return;
    if (method === 'POST' && registrationIsClosed(summary)) return;
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setPending(method === 'GET' ? 'check' : 'submit');
    try {
      const current = await getAttendanceState(event.id, method, controller.signal);
      if (controller.signal.aborted) return;
      setAttendance(current);
      if (method !== 'GET' || attendance?.kind === 'waiting' || staleCount) {
        try {
          const updated = await feedService.getEventSummary(event.id, controller.signal);
          if (!controller.signal.aborted) {
            setSummary(updated);
            setStaleCount(false);
          }
        } catch {
          if (!controller.signal.aborted) setStaleCount(true);
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(method === 'GET'
          ? 'Could not check your attendance.'
          : 'Could not update your attendance. Check your status and try again.');
      }
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        if (!controller.signal.aborted) setPending(undefined);
      }
    }
  }

  const confirmed = attendance?.kind === 'confirmed';
  const waiting = attendance?.kind === 'waiting';
  const closed = registrationIsClosed(summary);
  const full = summary.capacity !== null && summary.joinedCount >= summary.capacity;
  let actionLabel = full ? 'Join waitlist' : 'Join event';
  if (confirmed) actionLabel = 'Withdraw RSVP';
  else if (waiting) actionLabel = 'Leave waitlist';
  if (pending === 'submit') actionLabel = 'Updating attendance…';

  const canAct = !!attendance && (confirmed || waiting || !closed);
  const eventDate = summary.date || 'Date to be confirmed';
  const eventTime = summary.time ? ' · ' + (/^\d{2}:\d{2}/.test(summary.time)
    ? summary.time.slice(0, 5) + ' Berlin time' : summary.time) : '';
  return (
    <article className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <header className="flex items-start gap-3">
        <Avatar avatar={summary.clubImage} size={32} />
        <div className="min-w-0">
          <p className="break-words text-sm text-gray-600">{summary.clubName}</p>
          <h2 className="break-words font-semibold text-gray-900">
            {summary.visibility === 'PUBLIC'
              ? <Link to={'/events/' + encodeURIComponent(summary.id)} className="hover:underline">{summary.title}</Link>
              : summary.title}
          </h2>
        </div>
      </header>
      <div className="space-y-1 text-sm text-gray-700">
        <p className="flex items-start gap-2"><CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{eventDate}{eventTime}</span>
        </p>
        <p className="flex items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{summary.location || 'Location to be confirmed'}</span>
        </p>
      </div>
      {summary.description && <p className="whitespace-pre-wrap break-words text-gray-700">{summary.description}</p>}
      <p className="flex items-center gap-2 text-sm text-gray-600">
        <Users aria-hidden="true" className="h-4 w-4" />
        <span>{summary.joinedCount} confirmed{staleCount ? ' at last refresh' : ''}</span>
      </p>
      {pending === 'check' && <p role="status" className="text-sm text-gray-700">Checking your attendance…</p>}
      {confirmed && <p role="status" className="text-sm font-semibold text-teal-900">Your RSVP is confirmed.</p>}
      {attendance?.kind === 'waiting' && <p role="status" className="text-sm font-semibold text-orange-900">
        Waitlist position: {attendance.position}. This is not a reservation.
      </p>}
      {!confirmed && !waiting && closed && <p className="text-sm text-gray-700">Registration closed.</p>}
      <div className="flex flex-wrap gap-2">
        {canAct && <Button
          type="button" disabled={!!pending} variant={confirmed || waiting ? 'outline' : 'primary'}
          aria-busy={pending === 'submit'}
          onClick={() => void updateAttendance(confirmed || waiting ? 'DELETE' : 'POST')}
        >
          {actionLabel}
        </Button>}
        {(waiting || error) && <Button type="button" variant="outline" disabled={!!pending}
          onClick={() => void updateAttendance('GET')}>Check status</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </article>
  );
}

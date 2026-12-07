import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CheckCircle2, Clock3, Link2, MapPin, Users } from 'lucide-react';
import { ApiError } from '../../services/api';
import { useAuth } from '../auth/hooks/useAuth';
import { getAttendanceState, getOwnAttendanceWithoutDetails, getPublicEvent, type EventAttendance } from './api';
import { clockLabel, dateLabel } from './display';
import EventLoadState from './EventLoadState';
import PublicEventStatus, { eventIsOpen } from './PublicEventStatus';
import type { PublicEvent } from './types';

const primary = 'inline-flex min-h-[3rem] w-full items-center justify-center rounded-xl bg-orange-700 px-5 py-3 text-center font-semibold text-white hover:bg-orange-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto';
const secondary = 'inline-flex min-h-[3rem] items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 disabled:cursor-not-allowed disabled:opacity-70';

function ShareEvent({ event }: { event: PublicEvent }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const snapshot = useRef<HTMLInputElement>(null);
  const eventUrl = new URL('/events/' + encodeURIComponent(event.id), window.location.origin).href;
  const share = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: event.title, url: eventUrl });
        setStatus('idle');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(eventUrl);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  };

  useEffect(() => {
    if (status === 'manual') {
      snapshot.current?.focus();
      snapshot.current?.select();
    }
  }, [status]);

  return (
    <div>
      <button type="button" className={secondary} onClick={share}>
        <Link2 aria-hidden="true" className="h-4 w-4" /> Share event
      </button>
      {status === 'copied' && <p role="status" className="mt-2 text-sm text-teal-800">Event link copied.</p>}
      {status === 'manual' && <div className="mt-2">
        <label htmlFor="public-event-link" className="block text-sm font-medium text-slate-700">Copy this link to share the event</label>
        <input ref={snapshot} id="public-event-link" readOnly value={eventUrl}
          className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-base text-slate-800" />
      </div>}
    </div>
  );
}

function SignedInAttendance({ event }: { event: PublicEvent }) {
  const { token } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [attendance, setAttendance] = useState<EventAttendance | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState('');
  const pendingRef = useRef(false);
  const mutation = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const isOpen = eventIsOpen(event);

  useEffect(() => () => mutation.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    setAttendance(null);
    setActionError('');
    setLoadError(false);
    getAttendanceState(event.id, 'GET', controller.signal).then(result => {
      if (!controller.signal.aborted) setAttendance(result);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [event.id, token, attempt]);

  const toggle = async () => {
    if (pendingRef.current || !attendance) return;
    const withdrawing = attendance.kind !== 'unregistered';
    if (!withdrawing && !eventIsOpen(event)) return;
    const controller = new AbortController();
    mutation.current = controller;
    pendingRef.current = true;
    setPending(true);
    setActionError('');
    try {
      const confirmed = await getAttendanceState(event.id, withdrawing ? 'DELETE' : 'POST', controller.signal);
      if (!controller.signal.aborted) setAttendance(confirmed);
    } catch {
      if (!controller.signal.aborted) setActionError(withdrawing
        ? 'Could not update your attendance. Your existing status is still shown.'
        : 'Could not confirm your request. Try again.');
    } finally {
      if (mutation.current === controller) {
        mutation.current = null;
        pendingRef.current = false;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  };

  if (loadError) return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-red-800">Could not check your RSVP.</p>
      <button type="button" className={secondary} onClick={() => setAttempt(count => count + 1)}>Try again</button>
    </div>
  );
  if (!attendance) return <p role="status" className="text-sm text-slate-700">Checking your RSVP…</p>;
  const confirmed = attendance.kind === 'confirmed';
  const waiting = attendance.kind === 'waiting';
  if (!confirmed && !waiting && !isOpen) return <p className="text-sm text-slate-700">New RSVPs are closed for this event.</p>;

  const label = pending
    ? confirmed ? 'Withdrawing…' : waiting ? 'Leaving waitlist…' : 'Submitting…'
    : confirmed ? 'Withdraw RSVP' : waiting ? 'Leave waitlist' : 'RSVP to this event';

  return (
    <div className="space-y-3">
      {confirmed && <p role="status" className="flex items-center gap-2 font-semibold text-teal-800">
        <CheckCircle2 aria-hidden="true" className="h-5 w-5" /> Your RSVP is confirmed.
      </p>}
      {attendance.kind === 'waiting' && <div role="status" className="rounded-xl bg-white p-3 text-sm text-slate-800">
        <p className="font-semibold">You’re on the waitlist (position {attendance.position}).</p>
        <p className="mt-1">This is not a reservation.</p>
      </div>}
      <div className="flex flex-wrap gap-2">
        <button className={confirmed || waiting ? secondary : primary} type="button" onClick={toggle} disabled={pending} aria-busy={pending}>
          {label}
        </button>
        {(waiting || actionError) && (
          <button type="button" className={secondary} disabled={pending} onClick={() => setAttempt(count => count + 1)}>
            Check status
          </button>
        )}
      </div>
      {actionError && <p role="alert" className="text-sm text-red-800">{actionError}</p>}
    </div>
  );
}

// A former attendee can manage only their own RSVP after losing access.
function PrivateAttendanceFallback({ eventId }: { eventId: string }) {
  type Status = 'confirmed' | 'waiting' | 'unregistered' | 'loading' | 'unavailable' | 'error' | 'removed';
  const [status, setStatus] = useState<Status>('loading');
  const [tryCount, retry] = useState(0);
  const [pending, setPending] = useState(false);
  const [withdrawError, setWithdrawError] = useState(false);
  const withdrawal = useRef<AbortController | null>(null);
  useEffect(() => () => withdrawal.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    getOwnAttendanceWithoutDetails(eventId, 'GET', controller.signal).then(result => {
      if (!controller.signal.aborted) setStatus(result);
    }).catch(error => {
      if (!controller.signal.aborted) setStatus(error instanceof ApiError && error.status === 404 ? 'unavailable' : 'error');
    });
    return () => controller.abort();
  }, [eventId, tryCount]);

  const withdraw = async () => {
    if (withdrawal.current) return;
    const controller = new AbortController();
    withdrawal.current = controller;
    setPending(true);
    setWithdrawError(false);
    try {
      await getOwnAttendanceWithoutDetails(eventId, 'DELETE', controller.signal);
      if (!controller.signal.aborted) setStatus('removed');
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ApiError && error.status === 404) setStatus('unavailable');
        else setWithdrawError(true);
      }
    } finally {
      if (withdrawal.current === controller) withdrawal.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  };

  if (status === 'loading') return <EventLoadState kind="loading" message="Checking your RSVP…" />;
  if (status === 'error') return <EventLoadState kind="error" message="Could not check your RSVP." retry={() => retry(count => count + 1)} />;
  if (status === 'unavailable' || status === 'unregistered') {
    return <EventLoadState kind="empty" message="This event is unavailable." />;
  }
  if (status === 'removed') return (
    <p role="status" className="rounded-xl bg-teal-50 p-4 font-medium text-teal-900">Your RSVP or waitlist entry was removed.</p>
  );
  return (
    <section aria-label="Manage your RSVP" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h1 className="text-xl font-bold">Manage your RSVP</h1>
      <p className="text-sm text-slate-700">Event details aren’t available here. You can still update your own attendance.</p>
      <p className="text-sm font-semibold text-slate-900">
        {status === 'waiting' ? 'You’re on the waitlist.' : 'You have a confirmed RSVP.'}
      </p>
      <button type="button" className={secondary} disabled={pending} onClick={withdraw}>
        {pending ? 'Updating…' : status === 'waiting' ? 'Leave waitlist' : 'Withdraw RSVP'}
      </button>
      {withdrawError && <p role="alert" className="text-sm text-red-800">Could not remove your RSVP. Please try again.</p>}
    </section>
  );
}

function EventDetail({ eventId }: { eventId: string }) {
  const { token } = useAuth();
  const location = useLocation();
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'unavailable'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    getPublicEvent(eventId, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setEvent(result);
        setStatus(result.visibility === 'PUBLIC' ? 'ready' : 'unavailable');
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        setStatus(error instanceof ApiError && error.status === 404 ? 'unavailable' : 'error');
      }
    });
    return () => controller.abort();
  }, [eventId, attempt]);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-14 pt-5 sm:px-8 sm:pt-8">
      <Link to="/events" className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-slate-700 hover:text-orange-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back to this week
      </Link>
      {status === 'loading' && <EventLoadState kind="loading" message="Loading event…" />}
      {status === 'error' && <EventLoadState kind="error" message="The event could not be loaded." retry={() => setAttempt(value => value + 1)} />}
      {status === 'unavailable' && (token ? <PrivateAttendanceFallback eventId={eventId} />
        : <EventLoadState kind="empty" message="This event is unavailable." />)}
      {status === 'ready' && event && (
        <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="bg-slate-950 px-4 py-5 text-white sm:px-8 sm:py-9">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 break-words text-sm font-semibold text-orange-300">
                <Users aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{event.clubName}</span>
              </p>
              <PublicEventStatus event={event} />
            </div>
            <h1 className="break-words text-3xl font-black leading-tight tracking-tight sm:text-5xl">{event.title}</h1>
          </header>

          <div className="grid items-start gap-4 p-4 sm:gap-6 sm:p-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
            <section aria-label="Event information" className="min-w-0">
              <dl className="space-y-3 rounded-2xl bg-slate-50 p-4 text-slate-800">
                <div className="flex items-start gap-3">
                  <CalendarDays aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" />
                  <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Date</dt>
                    <dd><time dateTime={event.date}>{dateLabel(event.date)}</time></dd></div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock3 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" />
                  <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Start time</dt>
                    <dd>{clockLabel(event.time)} · Berlin time</dd></div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" />
                  <div className="min-w-0"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Location</dt>
                    <dd className="break-words">{event.location || 'To be confirmed'}</dd></div>
                </div>
              </dl>
            </section>
            <section aria-labelledby="public-event-attendance" className="min-w-0 rounded-2xl border border-orange-200 bg-orange-50 p-4 sm:p-5 lg:row-span-2">
              <h2 id="public-event-attendance" className="mb-3 text-lg font-bold text-slate-950">Attendance</h2>
              {token ? <SignedInAttendance event={event} /> : eventIsOpen(event) ? (
                <>
                  <p className="mb-3 text-sm text-slate-700">Sign in to RSVP. We’ll bring you back to this event.</p>
                  <Link to="/login" state={{ from: location }} className={primary}>Sign in to RSVP</Link>
                </>
              ) : <p className="text-sm text-slate-700">New RSVPs are closed for this event.</p>}
              <div className="mt-5 border-t border-orange-200 pt-4">
                <ShareEvent event={event} />
              </div>
            </section>
            {event.description && <section aria-labelledby="event-description" className="min-w-0">
              <h2 id="event-description" className="text-xl font-bold text-slate-950">About the event</h2>
              <p className="mt-2 whitespace-pre-wrap break-words leading-7 text-slate-700">{event.description}</p>
            </section>}
          </div>
        </article>
      )}
    </main>
  );
}

export default function PublicEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return eventId ? <EventDetail key={eventId} eventId={eventId} /> : null;
}

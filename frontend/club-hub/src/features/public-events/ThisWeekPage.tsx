import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock3, MapPin, Sparkles } from 'lucide-react';
import { useCampus } from '../campus/CampusProvider';
import { EVENT_PAGE_SIZE, listPublicEvents } from './api';
import { campusWeek, clockLabel, dateLabel } from './display';
import PublicEventStatus from './PublicEventStatus';
import EventLoadState from './EventLoadState';
import type { PublicEvent } from './types';

function EventCard({ event }: { event: PublicEvent }) {
  return (
    <li className="min-w-0">
      <Link to={'/events/' + encodeURIComponent(event.id)}
        aria-label={'View ' + event.title}
        className="group flex h-full flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-orange-400 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-[4rem] shrink-0 rounded-2xl bg-orange-50 px-3 py-2 text-center text-orange-900">
            <time dateTime={event.date} className="block leading-tight">
              <span className="block text-xs font-semibold uppercase tracking-wide">{dateLabel(event.date, 'weekday')}</span>
              <span className="text-sm font-bold">{dateLabel(event.date, 'short')}</span>
            </time>
          </div>
          <PublicEventStatus event={event} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium text-slate-600">{event.clubName}</p>
          <h2 className="mt-1 break-words text-xl font-bold leading-tight text-slate-950">{event.title}</h2>
          {event.description && <p className="mt-2 line-clamp-2 break-words text-sm text-slate-600">
            {event.description}
          </p>}
        </div>
        <div className="flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="min-w-0 space-y-1 text-sm text-slate-700">
            <p className="flex items-start gap-2"><Clock3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{clockLabel(event.time)}</span></p>
            <p className="flex items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{event.location || 'Location to be confirmed'}</span></p>
          </div>
          <ArrowRight aria-hidden="true" className="mb-1 h-5 w-5 shrink-0 text-orange-700 transition group-hover:translate-x-1 motion-reduce:transition-none" />
        </div>
      </Link>
    </li>
  );
}

export default function ThisWeekPage() {
  const { metadata } = useCampus();
  const week = campusWeek();
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [canLoadMore, setCanLoadMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    listPublicEvents(week.date, week.through, offset, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const publicEvents = result.filter(event => event.visibility === 'PUBLIC');
      setEvents(previous => offset === 0
        ? publicEvents
        : [...previous, ...publicEvents.filter(event => !previous.some(item => item.id === event.id))]);
      setCanLoadMore(result.length === EVENT_PAGE_SIZE && offset + EVENT_PAGE_SIZE <= 10_000);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [week.date, week.through, offset, attempt]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-14 pt-5 sm:px-8 sm:pt-8">
      <header className="relative overflow-hidden rounded-3xl bg-slate-950 px-4 py-5 text-white sm:px-9 sm:py-10">
        <div aria-hidden="true" className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-orange-600 opacity-25 blur-3xl" />
        <p className="relative flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-orange-300">
          <Sparkles aria-hidden="true" className="h-4 w-4" />
          {metadata?.campusLabel || 'Campus events'}
        </p>
        <h1 className="relative mt-2 text-3xl font-black tracking-tight sm:text-5xl">This week</h1>
        <p className="relative mt-2 max-w-lg text-sm leading-6 text-slate-200 sm:text-base">
          Find your next club meetup, workshop or campus event. No account needed to browse.
        </p>
        <p className="relative mt-3 flex items-center gap-2 text-sm font-medium text-white">
          <CalendarDays aria-hidden="true" className="h-4 w-4 text-orange-300" />
          {week.label} · Berlin time
        </p>
      </header>

      <section className="mt-5 sm:mt-7" aria-labelledby="public-event-list">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="public-event-list" className="text-xl font-bold text-slate-950">Upcoming public events</h2>
          {events.length > 0 && <p className="text-sm text-slate-600">{events.length} {events.length === 1 ? 'event' : 'events'} shown</p>}
        </div>
        {events.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {events.map(event => <EventCard key={event.id} event={event} />)}
          </ul>
        )}
        {loading && <div className={events.length ? 'mt-4' : ''}>
          <EventLoadState kind="loading" message="Loading events…" />
        </div>}
        {error && <div className={events.length ? 'mt-4' : ''}>
          <EventLoadState kind="error" message="Events could not be loaded." retry={() => setAttempt(value => value + 1)} />
        </div>}
        {!loading && !error && !events.length && <EventLoadState kind="empty" message="No public events are scheduled for the rest of this week." />}
        {!loading && !error && canLoadMore && (
          <button type="button" onClick={() => setOffset(value => value + EVENT_PAGE_SIZE)}
            className="mx-auto mt-6 block rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
            Load more events
          </button>
        )}
      </section>
    </main>
  );
}

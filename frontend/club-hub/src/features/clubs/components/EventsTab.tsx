import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Club, Event as ClubEvent, EventVisibility, Role } from '../types';
import { CalendarDays, ChevronLeft, ChevronRight, Copy, Download, MapPin, Plus, Users as UsersIcon } from 'lucide-react';
import Button from '../../../components/Button';
import ProcessingBox from '../../../components/ProcessingBox';
import { useProfile } from '../../profile/hooks/useProfile';
import { clubService } from '../services/ClubService';
import { mapEvent } from '../mappers';
import { clientApi } from '../../../services/api/ClientApi';
import { ApiError } from '../../../services/api';
import { campusNow, hasStarted } from '../../public-events/display';
import Avatar from '../../../components/Avatar';
import OrganizerCheckIn from '../../check-in/OrganizerCheckIn';

/** Props for the club Events tab. */
interface EventsTabProps {
  club: Club;
  onClubUpdate: (c: Club) => void;
  onEventUpdate: (clubId: string, event: ClubEvent) => void;
  userRole?: Role;
  focusedEventId?: string | null;
}

const STATUSES = [
  { value: 'SCHEDULED', label: 'Scheduled',  bg: 'bg-orange-100', text: 'text-orange-600' },
  { value: 'COMPLETED', label: 'Completed',  bg: 'bg-gray-100',   text: 'text-gray-600'   },
  { value: 'CANCELLED', label: 'Cancelled',  bg: 'bg-red-100',    text: 'text-red-600'    },
] as const;
type Status = typeof STATUSES[number]['value'];
type RSVPState = { pending: boolean; error?: string };
type Attendance = { joined: boolean; waitlisted: boolean; waitlistPosition: number | null };
type EventFilter = 'upcoming' | 'past' | 'all';
const filters: { value: EventFilter; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past & closed' },
  { value: 'all', label: 'All events' },
];
const fieldClass = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100';

// Club event dates are local calendar dates, not UTC timestamps.
function calendarDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function eventStatus(event: ClubEvent) {
  return STATUSES.find(s => s.value === event.status?.toUpperCase()) ?? STATUSES[0];
}

/**
 * Events tab with a mini-calendar, CRUD for events, and CSV export of attendees.
 */
export default function EventsTab({ club, onClubUpdate, onEventUpdate, userRole, focusedEventId }: EventsTabProps) {
  const { user } = useProfile();
  const today = new Date();
  const [year, setYear]       = useState(today.getFullYear());
  const [month, setMonth]     = useState(today.getMonth());
  const [selectedDay, setDay] = useState<number|null>(null);
  const [filter, setFilter] = useState<EventFilter>(focusedEventId ? 'all' : 'upcoming');
  const [eventMessage, setEventMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<ClubEvent['id'] | null>(null);
  const [confirmId, setConfirmId] = useState<ClubEvent['id'] | null>(null);
  const [attendancePanelId, setAttendancePanelId] = useState<ClubEvent['id'] | null>(null);
  const [exportingId, setExportingId] = useState<ClubEvent['id'] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const canOrganize = userRole === 'ADMIN' || userRole === 'MODERATOR';
  const dateFilter = selectedDay == null ? null : calendarDate(year, month, selectedDay);
  const todayKey = campusNow().date;
  const focusedCard = useRef<HTMLElement | null>(null);
  useEffect(() => { if (focusedEventId) { setDay(null); setFilter('all'); } }, [focusedEventId]);
  const currentClub = useRef(club);
  useEffect(() => { currentClub.current = club; }, [club]);

  // Form state
  const [showForm, setShowForm]   = useState(false);
  const [editingId, setEditingId] = useState<number|null>(null);
  const [title, setTitle]         = useState('');
  const [date, setDate]           = useState('');
  const [time, setTime]           = useState('');
  const [location, setLocation]   = useState('');
  const [desc, setDesc]           = useState('');
  const [status, setStatus]       = useState<Status>('SCHEDULED');
  const [visibility, setVisibility] = useState<EventVisibility>('PRIVATE');
  const [copying, setCopying] = useState(false);
  const [capacity, setCapacity] = useState('');
  const [attendance, setAttendance] = useState<Record<string, Attendance>>({});
  const [attendanceLoadFailed, setAttendanceLoadFailed] = useState<Record<string, boolean>>({});
  const [attendanceAttempt, setAttendanceAttempt] = useState(0);
  const attendanceMutations = useRef<Record<string, number>>({});
  const activeAttendanceRequests = useRef(new Set<string>());
  const [error, setError]         = useState<string|null>(null);
  const [saving, setSaving]       = useState(false);

  const [rsvp, setRSVPByEvent] = useState<Partial<Record<ClubEvent['id'], RSVPState>>>({});
  const pendingRSVP = useRef(new Set<ClubEvent['id']>());
  const rsvpRevision = useRef(0);
  const setRSVP = (eventId: ClubEvent['id'], next: RSVPState) =>
    setRSVPByEvent(previous => ({ ...previous, [eventId]: next }));

  // reset editingId when form closes
  useEffect(() => {
    if (!showForm) {
      setEditingId(null);
      setCopying(false);
    }
  }, [showForm]);

  // Fetch fresh events for this club so attendees are up to date
  useEffect(() => {
    let active = true;
    setLoadError(false);
    const revision = rsvpRevision.current;
    (async () => {
      try {
        const events = await clubService.listEvents(club.id);
        if (active && rsvpRevision.current === revision) onClubUpdate({ ...currentClub.current, events });
      } catch {
        if (active) setLoadError(true);
      }
    })();
    return () => { active = false; };
  }, [club.id, loadAttempt]);

  const prev = () => {
    const m = month === 0 ? 11 : month - 1;
    const y = month === 0 ? year - 1 : year;
    setMonth(m); setYear(y); setDay(null);
  };
  const next = () => {
    const m = month === 11 ? 0 : month + 1;
    const y = month === 11 ? year + 1 : year;
    setMonth(m); setYear(y); setDay(null);
  };

  const openForm = (ev?: ClubEvent, duplicate = false) => {
    if (!canOrganize || saving) return;
    setCopying(duplicate);
    if (ev) {
      setEditingId(duplicate ? null : ev.id);
      setTitle(ev.title);
      setDate(duplicate ? '' : ev.date);
      setTime(ev.time);
      setLocation(ev.location || '');
      setDesc(ev.description || '');
      setStatus(duplicate ? 'SCHEDULED' : eventStatus(ev).value);
      setVisibility(!duplicate && ev.visibility === 'PUBLIC' ? 'PUBLIC' : 'PRIVATE');
      setCapacity(ev.capacity == null ? '' : String(ev.capacity));
    } else {
      setEditingId(null);
      setTitle(''); setDate(''); setTime('');
      setLocation(''); setDesc('');
      setStatus('SCHEDULED');
      setVisibility('PRIVATE');
      setCapacity('');
    }
    setError(null);
    setEventMessage(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canOrganize || saving) return;
    setError(null);
    if (!title.trim() || !date || !time) {
      setError('Enter an event name, date and time.');
      return;
    }

    const maxAttendees = capacity.trim() === '' ? null : Number(capacity);
    if (maxAttendees != null && (!Number.isInteger(maxAttendees) || maxAttendees < 1 || maxAttendees > 2147483647)) {
      setError('Capacity must be a positive whole number. Leave it empty for unlimited places.');
      return;
    }
    const editedEvent = club.events.find(event => event.id === editingId);
    if (editedEvent && maxAttendees != null && maxAttendees < (editedEvent.joined ?? editedEvent.participants?.length ?? 0)) {
      setError('Capacity cannot be lower than the current number of confirmed attendees.');
      return;
    }
    const payload = {
      title: title.trim(),
      date,
      time,
      description: desc.trim(),
      location: location.trim(),
      status,
      visibility,
      capacity: maxAttendees,
    };

    try {
      setSaving(true);
      const updated = editingId != null
        ? await clubService.updateEvent(club.id, editingId, payload)
        : await clubService.createEvent(club.id, payload);
      if (currentClub.current.id !== club.id) return;
      rsvpRevision.current++;
      if (editingId != null) {
        onEventUpdate(club.id, updated);
      } else {
        const latest = currentClub.current;
        onClubUpdate({ ...latest, events: [updated, ...latest.events.filter(ev => ev.id !== updated.id)] });
      }
      setDay(null);
      setFilter('all');
      setShowForm(false);
      setEventMessage({ kind: 'success', text: editingId != null ? 'Event updated.' : 'Event created.' });
    } catch {
      setError('Could not save this event. Your changes are still here. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: ClubEvent['id']) => {
    if (!canOrganize || deletingId != null || confirmId !== id) return;
    setDeletingId(id);
    setEventMessage(null);
    try {
      await clubService.deleteEvent(club.id, id);
      if (currentClub.current.id !== club.id) return;
      rsvpRevision.current++;
      const latest = currentClub.current;
      onClubUpdate({ ...latest, events: latest.events.filter(ev => ev.id !== id) });
      setConfirmId(null);
      setEventMessage({ kind: 'success', text: 'Event deleted.' });
    } catch (error) {
      const protectedEvent = error instanceof ApiError && error.code === 'CLB-00-0000-0017';
      setEventMessage({ kind: 'error', text: protectedEvent
        ? 'Set the event status to Cancelled to preserve registrations and notify attendees.'
        : 'Could not delete the event. Please try again.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleJoinToggle = async (ev: ClubEvent) => {
    if (!user || pendingRSVP.current.has(ev.id)) return;
    const eventId = String(ev.id);
    const own = attendance[eventId];
    const isJoined = own?.joined ?? ev.participants?.some(p => String(p.id) === String(user.id)) ?? false;
    const withdrawing = isJoined || own?.waitlisted === true;
    if (!withdrawing && eventStatus(ev).value !== 'SCHEDULED') return;

    pendingRSVP.current.add(ev.id);
    activeAttendanceRequests.current.add(eventId);
    attendanceMutations.current[eventId] = (attendanceMutations.current[eventId] ?? 0) + 1;
    setRSVP(ev.id, { pending: true });
    try {
      const updated = await clientApi.request<Attendance>(`/events/${encodeURIComponent(eventId)}/attendance`, {
        method: withdrawing ? 'DELETE' : 'POST',
      });
      setAttendance(previous => ({ ...previous, [eventId]: updated }));
      setRSVP(ev.id, { pending: false });
      rsvpRevision.current++;
      try {
        const updatedEvent = await clientApi.request(`/events/${encodeURIComponent(eventId)}`);
        onEventUpdate(club.id, mapEvent(updatedEvent));
      } catch {
        // The confirmed personal attendance state is still valid.
        setLoadAttempt(n => n + 1);
      }
    } catch {
      setRSVP(ev.id, {
        pending: false,
        error: withdrawing
          ? 'Could not withdraw from this event. Please try again.'
          : 'Could not register for this event. Please try again.',
      });
    } finally {
      pendingRSVP.current.delete(ev.id);
      activeAttendanceRequests.current.delete(eventId);
    }
  };

  const downloadCSV = async (ev: ClubEvent) => {
    if (!canOrganize || exportingId != null) return;
    setExportingId(ev.id);
    setEventMessage(null);
    try {
      // Only the organizer endpoint can supply attendee contact information.
      const { fileName, data } = await clientApi.request<{ fileName: string; data: string }>(
        `/events/${encodeURIComponent(String(ev.id))}/attendees/csv`,
      );
      const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      try {
        a.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setEventMessage({ kind: 'error', text: 'Could not download the attendee list. Please try again.' });
    } finally {
      setExportingId(null);
    }
  };

  const partitioned = useMemo(() => {
    const upcoming: ClubEvent[] = [];
    const past: ClubEvent[] = [];
    for (const event of club.events) {
      (event.date >= todayKey && eventStatus(event).value === 'SCHEDULED' ? upcoming : past).push(event);
    }
    const compare = (a: ClubEvent, b: ClubEvent) =>
      a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.title.localeCompare(b.title);
    return { upcoming: upcoming.sort(compare), past: past.sort((a, b) => compare(b, a)) };
  }, [club.events, todayKey]);

  const filtered = (dateFilter
    ? [...partitioned.upcoming, ...partitioned.past]
    : filter === 'all' ? [...partitioned.upcoming, ...partitioned.past] : partitioned[filter]
  ).filter(ev => dateFilter == null || ev.date === dateFilter);

  const focusedCardAvailable = !!focusedEventId && filtered.some(event => String(event.id) === focusedEventId);
  useEffect(() => {
    if (focusedCardAvailable && focusedCard.current) {
      focusedCard.current.focus({ preventScroll: true });
      focusedCard.current.scrollIntoView({ block: 'center' });
    }
  }, [focusedEventId, focusedCardAvailable]);

  // Check only currently visible capacity-limited events, not the entire history.
  const limitedEvents = filtered.filter(event => event.capacity != null).map(event => String(event.id)).sort().join(',');
  useEffect(() => {
    if (!user?.id || !limitedEvents) return;
    let active = true;
    const ids = limitedEvents.split(',');
    const refreshVisibleAttendance = () => {
      if (document.visibilityState === 'visible') setAttendanceAttempt(n => n + 1);
    };
    document.addEventListener('visibilitychange', refreshVisibleAttendance);
    async function readStatuses() {
      for (let offset = 0; active && offset < ids.length; offset += 6) {
        await Promise.all(ids.slice(offset, offset + 6).map(async (eventId) => {
          const revision = attendanceMutations.current[eventId] ?? 0;
          if (activeAttendanceRequests.current.has(eventId) || !active) return;
          try {
            const status = await clientApi.request<Attendance>(`/events/${encodeURIComponent(eventId)}/attendance`);
            if (active && (attendanceMutations.current[eventId] ?? 0) === revision) {
              setAttendance(previous => ({ ...previous, [eventId]: status }));
              setAttendanceLoadFailed(previous => ({ ...previous, [eventId]: false }));
            }
          } catch {
            if (active && (attendanceMutations.current[eventId] ?? 0) === revision) {
              setAttendanceLoadFailed(previous => ({ ...previous, [eventId]: true }));
            }
          }
        }));
      }
    }
    void readStatuses();
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refreshVisibleAttendance);
    };
  }, [limitedEvents, user?.id, attendanceAttempt]);

  // Monday-first calendar; match original date strings without UTC conversion.
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMon = new Date(year, month + 1, 0).getDate();
  const marked = new Set(
    club.events.map(ev => ev.date).filter(date => date.startsWith(calendarDate(year, month, 1).slice(0, 7))),
  );
  const cells: (number|null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMon; d++) cells.push(d);
  while (cells.length < 42) cells.push(null);

  return (
    <section aria-label={canOrganize ? 'Event manager' : 'Club events'} className="space-y-5">
      {saving && <ProcessingBox message={editingId != null ? 'Updating event...' : 'Creating event...'} />}

      <header className="flex flex-col gap-3 rounded-xl border border-orange-100 bg-orange-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">Club events</p>
          <h2 className="mt-1 text-xl font-bold text-gray-950">{canOrganize ? 'Event manager' : 'What’s happening'}</h2>
          <p className="mt-1 text-sm text-gray-700">
            {canOrganize ? 'Schedule events, manage registrations and review past meetups.' : 'Discover meetups and manage your registrations.'}
          </p>
        </div>
        {canOrganize && !showForm && (
          <Button type="button" onClick={() => openForm()} className="min-h-11 shrink-0 gap-2">
            <Plus className="h-4 w-4" aria-hidden="true" /> Create Event
          </Button>
        )}
      </header>

      {eventMessage && (
        <p role={eventMessage.kind === 'error' ? 'alert' : 'status'} className={eventMessage.kind === 'error'
          ? 'rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800'
          : 'rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800'}>
          {eventMessage.text}
        </p>
      )}
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>Could not refresh events. The list might be out of date.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setLoadAttempt(n => n + 1)}>Retry</Button>
        </div>
      )}

      {showForm && canOrganize && (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <h3 className="text-lg font-semibold text-gray-900">{editingId != null ? 'Edit event' : copying ? 'Duplicate event' : 'New event'}</h3>
          {copying && <p className="text-sm text-gray-600">Choose a new date. This copy starts private, with no registrations.</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-gray-800 sm:col-span-2">
              Event name <span aria-hidden="true">*</span>
              <input autoFocus required autoComplete="off" className={fieldClass} value={title} onChange={e => setTitle(e.target.value)} />
            </label>
            <label className="min-w-0 text-sm font-medium text-gray-800">
              Date <span aria-hidden="true">*</span>
              <input type="date" required className={fieldClass} value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <label className="min-w-0 text-sm font-medium text-gray-800">
              Local time <span aria-hidden="true">*</span>
              <input type="time" required className={fieldClass} value={time} onChange={e => setTime(e.target.value)} />
            </label>
            <label className="text-sm font-medium text-gray-800">
              Location
              <input className={fieldClass} value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Main campus, room 101" />
            </label>
            <label className="text-sm font-medium text-gray-800">
              Status
              <select className={fieldClass} value={status} onChange={e => setStatus(e.target.value as Status)}>
                {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-gray-800 sm:col-span-2">
              Attendee limit
              <input type="number" min={1} max={2147483647} step={1} inputMode="numeric"
                className={fieldClass} value={capacity} onChange={e => setCapacity(e.target.value)} />
              <span className="mt-1 block text-xs font-normal text-gray-600">
                Optional. If the event fills up, new registrations enter the waitlist.
              </span>
            </label>
            <label className="text-sm font-medium text-gray-800 sm:col-span-2">
              Visibility
              <select className={fieldClass} value={visibility} onChange={e => setVisibility(e.target.value as EventVisibility)}>
                <option value="PRIVATE">Club only</option>
                <option value="PUBLIC">Public campus discovery</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-gray-600">
                Public events show the event title, description, date, time and location to visitors, not the attendee list.
              </span>
            </label>
            <label className="text-sm font-medium text-gray-800 sm:col-span-2">
              Description
              <textarea rows={3} className={fieldClass} value={desc} onChange={e => setDesc(e.target.value)} placeholder="What should attendees know?" />
            </label>
          </fieldset>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{editingId != null ? 'Save changes' : 'Add event'}</Button>
          </div>
        </form>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-3">
          {dateFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
              <p className="text-sm font-semibold text-gray-900">Events on {dateFilter}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => setDay(null)}>Clear date</Button>
            </div>
          ) : (
            <div role="group" aria-label="Filter events" className="flex flex-wrap gap-2">
              {filters.map(option => {
                const active = option.value === filter;
                const count = option.value === 'all' ? club.events.length : partitioned[option.value].length;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(option.value)}
                    className={`min-h-10 rounded-full border px-3 py-1 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-600 ${active
                      ? 'border-orange-200 bg-orange-100 text-orange-900'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    {option.label} <span className="ml-1 text-xs">{count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {filtered.length === 0 && (
            <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-5 text-center sm:p-8">
              <CalendarDays className="mx-auto mb-2 h-6 w-6 text-orange-700" aria-hidden="true" />
              <p className="font-semibold text-gray-900">
                {dateFilter ? 'No events on this date.' : filter === 'upcoming' ? 'No upcoming events.' : filter === 'past' ? 'No past or closed events.' : 'This club has no events yet.'}
              </p>
              <p className="mt-1 text-sm text-gray-600">
                {canOrganize && !dateFilter ? 'Create a meetup to give members something to look forward to.' : 'Try a different filter or check back later.'}
              </p>
              {canOrganize && !dateFilter && !showForm && (
                <Button type="button" variant="outline" className="mt-3" onClick={() => openForm()}>Create Event</Button>
              )}
            </div>
          )}

          {filtered.map(ev => {
            const st = eventStatus(ev);
            const eventRSVP = rsvp[ev.id];
            const participants = ev.participants ?? [];
            const own = attendance[String(ev.id)];
            const isJoined = own?.joined ?? (!!user && participants.some(participant => String(participant.id) === String(user.id)));
            const isWaiting = own?.waitlisted === true;
            const confirmedCount = ev.joined ?? participants.length;
            const isFull = ev.capacity != null && confirmedCount >= ev.capacity;
            const loadingOwnStatus = !!user && ev.capacity != null && !own && !isJoined;
            const registrationClosed = st.value !== 'SCHEDULED' || hasStarted(ev);
            const canRSVP = !!user && !loadingOwnStatus && (isJoined || isWaiting || !registrationClosed);
            return (
              <article key={ev.id} ref={String(ev.id) === focusedEventId ? focusedCard : undefined}
                tabIndex={String(ev.id) === focusedEventId ? -1 : undefined}
                className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-700">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words font-semibold text-gray-950">{ev.title}</h3>
                  <div className="flex flex-wrap gap-1">
                    {canOrganize && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                      {ev.visibility === 'PUBLIC' ? 'Public' : 'Club only'}
                    </span>}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.bg} ${st.text}`}>{st.label}</span>
                  </div>
                </header>
                <div className="space-y-1 text-sm text-gray-700">
                  <p className="flex gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" /> <span>{ev.date} at {ev.time}</span></p>
                  <p className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" /> <span className="break-words">{ev.location || 'Location to be announced'}</span></p>
                </div>
                {ev.description && <p className="whitespace-pre-wrap break-words text-sm text-gray-700">{ev.description}</p>}
                <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                  <UsersIcon className="h-4 w-4" aria-hidden="true" />
                  <span>{ev.capacity != null ? `${confirmedCount} / ${ev.capacity} spots confirmed` : `${confirmedCount} joined`}</span>
                  {participants.length > 0 && (
                    <div className="ml-1 flex items-center -space-x-2" aria-hidden="true">
                      {participants.slice(0, 5).map(p => <Avatar key={p.id} avatar={p.avatar} size={24} />)}
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  onClick={() => handleJoinToggle(ev)}
                  disabled={!canRSVP || eventRSVP?.pending}
                  aria-busy={eventRSVP?.pending}
                  variant={isJoined || isWaiting ? 'outline' : 'primary'}
                  className="min-h-11 w-full sm:w-auto"
                >
                  {eventRSVP?.pending ? (isJoined || isWaiting ? 'Leaving…' : 'Registering…')
                    : isJoined ? 'Leave Event'
                      : isWaiting ? 'Leave waitlist'
                        : registrationClosed ? 'Registration Closed'
                          : loadingOwnStatus ? (attendanceLoadFailed[String(ev.id)] ? 'Attendance unavailable' : 'Checking attendance…')
                            : isFull ? 'Join waitlist' : 'Join Event'}
                </Button>
                {(isWaiting || isJoined) && (
                  <p role="status" className="text-sm font-medium text-gray-700">
                    {isWaiting ? own?.waitlistPosition != null ? `Waitlist position: ${own.waitlistPosition}` : 'On the waitlist' : 'Your place is confirmed.'}
                  </p>
                )}
                {(isWaiting || (loadingOwnStatus && attendanceLoadFailed[String(ev.id)] && !registrationClosed)) && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setAttendanceAttempt(n => n + 1)}>
                    {isWaiting ? 'Refresh waitlist status' : 'Retry attendance status'}
                  </Button>
                )}
                {eventRSVP?.error && <p role="alert" className="text-sm text-red-700">{eventRSVP.error}</p>}

                {canOrganize && (
                  <div className="space-y-2 border-t border-gray-100 pt-3">
                    {confirmId === ev.id ? (
                      <div role="group" aria-label="Confirm event deletion" className="space-y-2 rounded-lg bg-red-50 p-3">
                        <p className="text-sm text-red-900">Permanently delete this event? An event with RSVPs or attendance history must be cancelled instead.</p>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" size="sm" variant="outline" disabled={deletingId != null} onClick={() => setConfirmId(null)}>Keep event</Button>
                          <Button type="button" size="sm" variant="danger" disabled={deletingId != null} onClick={() => handleDelete(ev.id)}>
                            {deletingId === ev.id ? 'Deleting…' : 'Confirm delete'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" className="min-h-9" disabled={saving} onClick={() => openForm(ev)}>Edit</Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-9 gap-1" disabled={saving} onClick={() => openForm(ev, true)}>
                          <Copy className="h-4 w-4" aria-hidden="true" /> Duplicate
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-9"
                          aria-expanded={attendancePanelId === ev.id}
                          onClick={() => setAttendancePanelId(attendancePanelId === ev.id ? null : ev.id)}>
                          {attendancePanelId === ev.id ? 'Hide attendance' : 'View attendance'}
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-9 gap-1" disabled={exportingId != null} onClick={() => downloadCSV(ev)}>
                          <Download className="h-4 w-4" aria-hidden="true" /> {exportingId === ev.id ? 'Downloading…' : 'Attendee CSV'}
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-9 text-red-700" disabled={deletingId != null} onClick={() => { setEventMessage(null); setConfirmId(ev.id); }}>Delete</Button>
                      </div>
                    )}
                    {attendancePanelId === ev.id && <OrganizerCheckIn key={String(ev.id)} eventId={String(ev.id)} eventTitle={ev.title} canCheckIn={st.value === 'SCHEDULED'} />}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <aside aria-label="Event calendar" className="min-w-0 rounded-xl border border-gray-200 bg-white p-3 shadow-sm lg:self-start">
          <div className="mb-2 flex items-center justify-between">
            <Button type="button" size="sm" variant="outline" aria-label="Previous month" onClick={prev}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></Button>
            <span className="text-sm font-semibold text-gray-900">
              {new Date(year, month).toLocaleString('default', { month: 'long', year: 'numeric' })}
            </span>
            <Button type="button" size="sm" variant="outline" aria-label="Next month" onClick={next}><ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
          </div>
          <div className="mb-1 grid grid-cols-7 text-center text-xs text-gray-500" aria-hidden="true">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => <span key={i}>{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((day, i) => {
              if (day == null) return <span aria-hidden="true" key={i} />;
              const key = calendarDate(year, month, day);
              const hasEvent = marked.has(key);
              const isSelected = day === selectedDay;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDay(isSelected ? null : day)}
                  aria-label={hasEvent ? `${key}, has events` : key}
                  aria-pressed={isSelected}
                  aria-current={key === todayKey ? 'date' : undefined}
                  className={`relative min-h-9 min-w-0 rounded-lg text-sm text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-600 ${isSelected
                    ? 'bg-orange-200 font-semibold'
                    : key === todayKey ? 'bg-orange-50 font-semibold hover:bg-orange-100' : 'hover:bg-gray-100'}`}
                >
                  {day}
                  {hasEvent && <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-orange-700" />}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </section>
  );
}

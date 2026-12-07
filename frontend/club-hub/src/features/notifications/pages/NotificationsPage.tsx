import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bell, CalendarClock, CalendarX, Check, MapPin, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { notificationsService, type EventNotification } from '../services/NotificationsService';

const buttonClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 disabled:cursor-not-allowed disabled:opacity-60';

const formatDate = (date: string) => {
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime())) return date;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(value);
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<EventNotification[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const marking = useRef(false);
  const unreadFilter = useRef<HTMLButtonElement>(null);
  const postSaveFocus = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    postSaveFocus.current?.focus();
    postSaveFocus.current = null;
  }, [notifications]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    notificationsService.getAll()
      .then(items => { if (active) setNotifications(items); })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const markRead = async (item: EventNotification, button: HTMLButtonElement) => {
    if (marking.current || loading) return;
    const wasFocused = document.activeElement === button;
    marking.current = true;
    setBusy(item.id);
    setMarkError(null);
    setAnnounce('');
    try {
      await notificationsService.markAsRead(item.id);
      if (document.activeElement === button || (wasFocused && document.activeElement === document.body)) {
        postSaveFocus.current = filter === 'unread'
          ? unreadFilter.current
          : button.closest('li')?.querySelector('h2') ?? null;
      }
      setNotifications(items => items?.map(row => row.id === item.id ? { ...row, read: true } : row) ?? null);
      setAnnounce('Notification marked as read.');
    } catch {
      setMarkError(item.id);
    } finally {
      marking.current = false;
      setBusy(null);
    }
  };

  const unreadCount = notifications?.filter(item => !item.read).length ?? 0;
  const rows = notifications?.filter(item => filter === 'all' || !item.read) ?? [];

  return (
    <section className="mx-auto max-w-2xl space-y-4" aria-labelledby="notifications-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 id="notifications-title" className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="mt-1 text-sm text-gray-600">In-app updates about events you joined.</p>
        </div>
        <button type="button" className={buttonClass} disabled={loading || busy !== null}
          onClick={() => setRefresh(count => count + 1)}>
          <RefreshCw aria-hidden="true" className="h-4 w-4" /> {loadError ? 'Retry' : 'Refresh'}
        </button>
      </header>

      {notifications !== null && notifications.length > 0 && (
        <div role="group" aria-label="Filter notifications" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={filter === 'all'} aria-disabled={busy !== null}
            className={`${buttonClass} ${filter === 'all' ? 'ring-2 ring-gray-800' : ''}`}
            onClick={() => { if (!marking.current) setFilter('all'); }}>All</button>
          <button ref={unreadFilter} type="button" aria-pressed={filter === 'unread'} aria-disabled={busy !== null}
            className={`${buttonClass} ${filter === 'unread' ? 'ring-2 ring-gray-800' : ''}`}
            onClick={() => { if (!marking.current) setFilter('unread'); }}>Unread ({unreadCount})</button>
        </div>
      )}
      <p className="sr-only" role="status">{announce}</p>
      {loadError && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
        {notifications === null ? 'Could not load notifications.' : 'Could not refresh. Showing the last loaded notifications.'}
      </p>}
      {loading && <p role="status" className="text-sm text-gray-600">{notifications === null ? 'Loading notifications…' : 'Refreshing notifications…'}</p>}
      {!loading && notifications !== null && rows.length === 0 && (
        <div className="rounded-lg border bg-white p-8 text-center text-gray-600">
          <Bell aria-hidden="true" className="mx-auto mb-2 h-6 w-6" />
          <p className="font-medium text-gray-900">{filter === 'unread' ? 'You’re all caught up.' : 'No event updates yet.'}</p>
          {filter === 'all' && <p className="mt-1 text-sm">Changes and cancellations for events you joined will appear here.</p>}
        </div>
      )}
      {rows.length > 0 && <ul aria-label="Event notifications" className="space-y-3">
        {rows.map(item => {
          const cancelled = item.kind === 'CANCELLED';
          const venueChange = item.kind === 'LOCATION_CHANGED';
          const Icon = cancelled ? CalendarX : venueChange ? MapPin : CalendarClock;
          const destination = item.publicEvent === true && item.eventId
            ? { to: `/events/${encodeURIComponent(item.eventId)}`, label: 'View event' }
            : item.publicEvent === false && item.clubId
              ? { to: `/clubs/${encodeURIComponent(item.clubId)}?tab=events&event=${encodeURIComponent(item.eventId)}`, label: 'View club event' }
              : item.publicEvent === null && item.eventId
                ? { to: `/events/${encodeURIComponent(item.eventId)}`, label: 'Manage my RSVP' }
                : null;
          return (
            <li key={item.id} className={`rounded-lg border p-3 sm:p-4 ${item.read ? 'bg-white' : 'border-orange-200 bg-orange-50'}`}>
              <div className="flex items-start gap-3">
                <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-gray-700" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-sm font-semibold text-gray-900">{cancelled ? 'Event cancelled' : venueChange ? 'Event venue changed' : 'Event rescheduled'}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${item.read ? 'bg-gray-100 text-gray-700' : 'bg-orange-100 text-orange-900'}`}>{item.read ? 'Read' : 'Unread'}</span>
                  </div>
                  <h2 tabIndex={-1} className="break-words font-medium text-gray-900">{item.title || 'Event details unavailable'}</h2>
                  {!cancelled && !venueChange && item.date && (
                    <p className="mt-1 text-sm text-gray-700">
                      Updated schedule: <time dateTime={item.date}>{formatDate(item.date)}</time>
                      {item.time ? ` · ${item.time}` : ''}
                    </p>
                  )}
                  {!cancelled && item.publicEvent !== null && (item.location || venueChange) && <p className="mt-1 break-words text-sm text-gray-700">
                    {venueChange ? 'New venue:' : 'Venue:'} {item.location || 'To be announced'}
                  </p>}
                  {item.publicEvent === null && <p className="mt-1 text-sm text-gray-600">This event is no longer available to you.</p>}
                  <time dateTime={item.createdAt} className="mt-1 block text-xs text-gray-600">{new Date(item.createdAt).toLocaleString()}</time>
                  <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                    {destination && <Link className={buttonClass} to={destination.to}>{destination.label}</Link>}
                    {!item.read && (
                      <button type="button" aria-disabled={busy !== null || loading}
                        onClick={event => void markRead(item, event.currentTarget)}
                        className={`${buttonClass} ${busy !== null || loading ? 'cursor-not-allowed opacity-60' : ''}`}
                        aria-label={`Mark notification for ${item.title || 'unavailable event'} as read`}>
                        <Check aria-hidden="true" className="h-4 w-4" />{busy === item.id ? 'Saving…' : 'Mark read'}
                      </button>
                    )}
                  </div>
                  {markError === item.id && <p role="alert" className="mt-2 text-sm text-red-800">Could not mark this notification as read. Try again.</p>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>}
    </section>
  );
}

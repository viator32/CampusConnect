import React, { useEffect, useRef, useState } from 'react';
import { Bell, CalendarClock, CalendarX } from 'lucide-react';
import { notificationsService, type EventNotification } from '../services/NotificationsService';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<EventNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const marking = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    notificationsService.getAll()
      .then(items => { if (active) setNotifications(items); })
      .catch(() => { if (active) setError('Could not load notifications.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const markRead = async (id: string) => {
    if (marking.current) return;
    marking.current = true;
    setBusy(id);
    setError(null);
    try {
      await notificationsService.markAsRead(id);
      setNotifications(items => items.map(item => item.id === id ? { ...item, read: true } : item));
    } catch {
      setError('Could not mark this notification as read. Try again.');
    } finally {
      marking.current = false;
      setBusy(null);
    }
  };

  return (
    <section className="mx-auto max-w-2xl space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="mt-1 text-sm text-gray-600">Recent changes to events you joined.</p>
        </div>
        <button type="button" className="shrink-0 rounded border px-3 py-2 text-sm"
          disabled={loading || busy !== null} onClick={() => setRefresh(count => count + 1)}>
          Refresh
        </button>
      </header>
      {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}
      {loading && <p role="status" className="text-gray-600">Loading notifications…</p>}
      {!loading && !error && !notifications.length && (
        <div className="rounded border bg-white p-8 text-center text-gray-600">
          <Bell aria-hidden="true" className="mx-auto mb-2 h-6 w-6" />
          No event updates yet.
        </div>
      )}
      <ul className="space-y-3">
        {notifications.map(item => {
          const cancelled = item.kind === 'CANCELLED';
          const Icon = cancelled ? CalendarX : CalendarClock;
          return (
            <li key={item.id} className={`flex flex-wrap items-start gap-3 rounded-lg border p-4 ${item.read ? 'bg-white' : 'bg-orange-50'}`}>
              <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900">{cancelled ? 'Event cancelled' : 'Event rescheduled'}</p>
                <p className="break-words text-gray-900">{item.title}</p>
                {!cancelled && item.date && (
                  <p className="text-sm text-gray-700">
                    New date: <time dateTime={item.date}>{new Date(`${item.date}T12:00:00`).toLocaleDateString()}</time>
                    {item.time ? ` · ${item.time}` : ''}
                  </p>
                )}
                <time dateTime={item.createdAt} className="text-xs text-gray-600">{new Date(item.createdAt).toLocaleString()}</time>
              </div>
              {!item.read && (
                <button type="button" disabled={busy !== null || loading}
                  onClick={() => void markRead(item.id)}
                  className="rounded border bg-white px-3 py-2 text-sm"
                  aria-label={`Mark notification for ${item.title} as read`}>
                  {busy === item.id ? 'Saving…' : 'Mark read'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

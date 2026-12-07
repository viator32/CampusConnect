import { useEffect, useRef, useState } from 'react';
import Button from '../../components/Button';
import {
  type CheckInRoster,
  checkInLink,
  getCheckInRoster,
  issueCheckInChallenge,
  setAttendeeCheckIn,
} from './checkInApi';

export default function OrganizerCheckIn({ eventId, eventTitle, canCheckIn }: { eventId: string; eventTitle: string; canCheckIn: boolean }) {
  const [roster, setRoster] = useState<CheckInRoster | null>(null);
  const [qr, setQr] = useState<{ image: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [operation, setOperation] = useState<'loading' | 'qr' | 'manual' | null>('loading');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (!busy.current) void refresh();
    return () => { alive.current = false; };
  }, [eventId]);

  useEffect(() => {
    if (!qr) return;
    const updateTime = () => {
      const current = Date.now();
      setNow(current);
      if (current >= qr.expiresAt) setQr(null);
    };
    updateTime();
    const timer = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(timer);
  }, [qr]);

  async function run(kind: 'loading' | 'qr' | 'manual', action: () => Promise<void>, fallback: string) {
    if (busy.current) return;
    busy.current = true;
    setOperation(kind);
    setError('');
    setStatus('');
    try {
      await action();
    } catch {
      if (alive.current) setError(fallback);
    } finally {
      busy.current = false;
      if (alive.current) setOperation(null);
    }
  }

  function refresh() {
    return run('loading', async () => {
      const next = await getCheckInRoster(eventId);
      if (alive.current) { setRoster(next); setStatus('Attendance updated.'); }
    }, 'Could not load attendance. Refresh to try again.');
  }

  function generate() {
    if (!canCheckIn) return;
    return run('qr', async () => {
      setQr(null);
      const { default: QRCode } = await import('qrcode');
      const challenge = await issueCheckInChallenge(eventId);
      const expiresAt = Date.parse(challenge.expiresAt);
      if (!challenge.code || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        throw new Error('Invalid challenge expiry');
      }
      const url = checkInLink(window.location.origin, eventId, challenge.code);
      // The token is rendered on this device only. There is no remote QR service.
      const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 4, width: 256 });
      if (alive.current) {
        setNow(Date.now());
        setQr({ image: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), expiresAt });
        setStatus('New check-in QR is ready.');
      }
    }, 'Could not create a QR code. Check the event status or use manual check-in.');
  }

  function setCheckedIn(userId: string, checkedIn: boolean) {
    if (checkedIn && !canCheckIn) return;
    return run('manual', async () => {
      const next = await setAttendeeCheckIn(eventId, userId, checkedIn);
      if (alive.current) { setRoster(next); setStatus(checkedIn ? 'Attendee checked in.' : 'Check-in undone.'); }
    }, 'Could not update this attendee. Refresh the list and try again.');
  }

  const filtered = (roster?.attendees ?? []).filter(person => person.username.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const secondsLeft = qr ? Math.max(0, Math.ceil((qr.expiresAt - now) / 1000)) : 0;
  return (
    <section aria-label={`Attendance for ${eventTitle}`} className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-gray-950">Attendance</h4>
        <Button type="button" size="sm" className="min-h-11" variant="outline" disabled={operation !== null} onClick={() => void refresh()}>
          {operation === 'loading' ? 'Loading…' : 'Refresh attendance'}
        </Button>
      </div>
      {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      {status && <p role="status" className="sr-only">{status}</p>}
      {roster && (
        <>
          <p className="text-sm font-medium text-gray-800">{roster.checkedInCount} checked in · {roster.confirmedCount} confirmed RSVPs</p>
          <div className="space-y-2 border-y border-gray-200 py-3">
            <Button type="button" size="sm" className="min-h-11" disabled={operation !== null || !canCheckIn} onClick={() => void generate()}>
              {operation === 'qr' ? 'Generating…' : qr ? 'Replace QR code' : 'Generate check-in QR'}
            </Button>
            <p className="text-xs text-gray-600">{canCheckIn ? 'Show this short-lived QR code at the door. It can be shared, so it is not proof of physical presence. Use manual check-in when needed.' : 'This event is closed. You can still undo a recorded check-in.'}</p>
            {canCheckIn && qr && secondsLeft > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                <img src={qr.image} alt="Scan this QR code with a phone camera to open event check-in" width={256} height={256} className="h-auto w-full max-w-[16rem] rounded-lg border border-gray-200 bg-white" />
                <p className="text-sm font-medium text-gray-800">Expires in {secondsLeft} seconds</p>
              </div>
            )}
          </div>
          <label className="block text-sm font-medium text-gray-800">
            Find an attendee
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} className="mt-1 block min-h-11 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-base" />
          </label>
          {filtered.length ? (
            <ul className="divide-y divide-gray-200 md:max-h-80 md:overflow-auto rounded-md border border-gray-200 bg-white">
              {filtered.map(person => (
                <li key={person.userId} className="flex flex-wrap items-center justify-between gap-2 p-2">
                  <div className="min-w-0">
                    <p className="break-all text-sm font-medium text-gray-900">{person.username}</p>
                    <p className="text-xs text-gray-600">{person.checkedInAt ? 'Checked in' : 'Not checked in'}{person.registered === false ? ' · RSVP withdrawn' : ''}</p>
                  </div>
                  <Button type="button" size="sm" className="min-h-11" variant="outline" disabled={operation !== null || (!person.checkedInAt && (!canCheckIn || person.registered === false))}
                    aria-label={`${person.checkedInAt ? 'Undo check-in for' : 'Check in'} ${person.username}`}
                    onClick={() => void setCheckedIn(person.userId, !person.checkedInAt)}>
                    {person.checkedInAt ? 'Undo check-in' : 'Check in'}
                  </Button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-gray-600">{search ? 'No attendees match your search.' : 'No confirmed RSVPs to check in yet.'}</p>}
        </>
      )}
    </section>
  );
}

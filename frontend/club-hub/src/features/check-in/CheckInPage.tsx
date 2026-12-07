import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import Button from '../../components/Button';
import { confirmSelfCheckIn } from './checkInApi';

export default function CheckInPage() {
  const { eventId = '' } = useParams<{ eventId: string }>();
  return <StudentCheckIn key={eventId} eventId={eventId} />;
}

function StudentCheckIn({ eventId }: { eventId: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [checkedInAt, setCheckedInAt] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (!location.hash) return;
    if (!busy.current) {
      setCode(new URLSearchParams(location.hash.slice(1)).get('code') ?? '');
      setCheckedInAt(null);
      setError(false);
    }
    // Authentication has finished. Remove the sensitive fragment from browser history.
    navigate({ pathname: location.pathname }, { replace: true });
  }, [location.hash, location.pathname, navigate]);

  async function confirm() {
    if (busy.current || !eventId || !code) return;
    busy.current = true;
    setSubmitting(true);
    setError(false);
    try {
      const confirmed = await confirmSelfCheckIn(eventId, code);
      setCheckedInAt(confirmed.checkedInAt);
      setCode('');
    } catch {
      setError(true);
    } finally {
      setSubmitting(false);
      busy.current = false;
    }
  }

  return (
    <main className="mx-auto max-w-lg px-0 py-2 sm:p-8">
      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-labelledby="check-in-heading">
        <h1 id="check-in-heading" className="text-xl font-bold text-gray-950">Event check-in</h1>
        {checkedInAt ? (
          <p role="status" className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-green-900">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" /> You’re checked in.
          </p>
        ) : code ? (
          <>
            <p className="text-sm text-gray-700">Only confirm if you’re at the event and the organizer showed you this code.</p>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              Check-in didn’t go through. Make sure your registration is confirmed and the code is current, or ask the organizer to check you in.
            </p>}
            <Button type="button" className="min-h-11 w-full" disabled={submitting} aria-busy={submitting} onClick={() => void confirm()}>
              {submitting ? 'Checking in…' : 'Confirm check-in'}
            </Button>
          </>
        ) : (
          <p className="text-sm text-gray-700">Scan the current QR code shown by the organizer to check in. If the code has expired, ask for a new one.</p>
        )}
        <Link to="/events" className="inline-flex min-h-11 items-center text-sm font-medium text-orange-800 underline">Go to campus events</Link>
      </section>
    </main>
  );
}

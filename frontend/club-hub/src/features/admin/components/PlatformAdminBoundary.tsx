import { type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useProfile } from '../../profile/hooks/useProfile';

export function AdminNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <div className="mt-2 text-sm leading-6 text-slate-600">{children}</div>
    </div>
  );
}

/** A presentation boundary only: each future endpoint must authorize access on the server. */
export default function PlatformAdminBoundary({ children }: { children: ReactNode }) {
  const { user, refresh } = useProfile();
  const [retrying, setRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  if (!user) {
    return (
      <AdminNotice title="Platform access not confirmed">
        <p>CampusConnect needs to load your account before it can show this workspace.</p>
        <button
          type="button"
          className="mt-3 min-h-11 rounded-lg border border-slate-300 px-4 font-medium disabled:opacity-60"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true);
            setRetryFailed(false);
            try { await refresh(); } catch { setRetryFailed(true); } finally { setRetrying(false); }
          }}
        >
          {retrying ? 'Checking…' : 'Check again'}
        </button>
        {retryFailed && <p role="alert" className="mt-2 text-red-700">Could not load your account. Try again.</p>}
      </AdminNotice>
    );
  }
  if (String(user.role).toLowerCase() !== 'admin') {
    return (
      <AdminNotice title="Platform administrator access required">
        <p>Club administration applies only to your club. Find club tools from that club’s page.</p>
        <Link to="/my-clubs" className="mt-3 inline-flex min-h-11 items-center font-semibold text-slate-900 underline">
          Go to my clubs
        </Link>
      </AdminNotice>
    );
  }
  return <>{children}</>;
}

export function AdminPageHeader({ title, description, back }: { title: string; description: string; back?: boolean }) {
  return (
    <header className="space-y-3">
      {back && <Link to="/admin" className="inline-flex min-h-11 items-center text-sm font-medium underline">Back to platform administration</Link>}
      <div className="flex items-start gap-3">
        <Shield aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-orange-700" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{title}</h1>
          <p className="mt-1 max-w-prose text-sm leading-6 text-slate-600 sm:text-base">{description}</p>
        </div>
      </div>
    </header>
  );
}

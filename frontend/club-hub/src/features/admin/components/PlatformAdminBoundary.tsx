import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { usePlatformAccess } from '../hooks/usePlatformAccess';

export function AdminNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <div className="mt-2 text-sm leading-6 text-slate-600">{children}</div>
    </div>
  );
}

/** Presentation only; the server authorizes every privileged request. */
export default function PlatformAdminBoundary({ children, hideWhenDenied = false }: { children: ReactNode; hideWhenDenied?: boolean }) {
  const { status, retry } = usePlatformAccess();
  if (status === 'loading') {
    return <p role="status" className="text-sm text-slate-600">Checking platform permissions…</p>;
  }
  if (status === 'error') {
    return (
      <AdminNotice title="Platform access not confirmed">
        <p role="alert">Could not check your permissions. Try again.</p>
        <button type="button" className="mt-3 min-h-11 rounded-lg border border-slate-300 px-4 font-medium" onClick={retry}>Check again</button>
      </AdminNotice>
    );
  }
  if (status === 'denied') {
    if (hideWhenDenied) return null;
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

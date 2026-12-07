import { useEffect, useState, type FormEvent } from 'react';
import PlatformAdminBoundary, { AdminNotice, AdminPageHeader } from '../components/PlatformAdminBoundary';
import ReportForm from '../components/ReportForm';
import { platformModeration, type AuditEntry, type Decision, type QueuedReport } from '../services/platformModeration';

type Workspace = { queue: QueuedReport[]; journal: AuditEntry[] };
const formatDate = (value: string) => new Date(value).toLocaleString();

function ModerationWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<QueuedReport>();
  const [preview, setPreview] = useState<{ reportId: string; excerpt?: string | null; error?: true }>();
  const [decision, setDecision] = useState<Decision>('RESOLVED');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    setWorkspace(undefined);
    void Promise.all([platformModeration.queue(controller.signal), platformModeration.journal(controller.signal)])
      .then(([queue, journal]) => { if (!controller.signal.aborted) setWorkspace({ queue, journal }); })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [version]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const reportId = selected.id;
    void platformModeration.preview(reportId, controller.signal)
      .then(({ excerpt }) => { if (!controller.signal.aborted) setPreview({ reportId, excerpt }); })
      .catch(() => { if (!controller.signal.aborted) setPreview({ reportId, error: true }); });
    return () => controller.abort();
  }, [selected]);

  async function record(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy || !reason.trim()) return;
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      await platformModeration.decide(selected.id, decision, reason.trim());
      setSelected(undefined);
      setReason('');
      setSaved(true);
      setVersion(current => current + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5" aria-labelledby="queue-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="queue-title" className="text-xl font-semibold">Moderation queue</h2>
        <button className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium disabled:opacity-50" onClick={() => setVersion(current => current + 1)} disabled={loading || busy}>
          Refresh queue
        </button>
      </div>
      {loading && <p role="status">Loading reports and decisions…</p>}
      {loadError && <p role="alert" className="text-red-700">Could not load reports or decisions. Refresh to try again.</p>}
      {saved && <p role="status" className="text-emerald-800">Decision recorded.</p>}
      {workspace && (
        <>
          <p className="text-sm text-slate-600">Up to 50 oldest unresolved reports. Recording a decision does not remove content.</p>
          {workspace.queue.length === 0 && <AdminNotice title="No open reports">New reports will appear here.</AdminNotice>}
          <ul className="grid gap-3">
            {workspace.queue.map(report => (
              <li key={report.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{report.targetType === 'POST' ? 'Post report' : 'Discussion report'}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{report.reason}</p>
                  <time className="mt-1 block text-sm text-slate-600" dateTime={report.createdAt}>{formatDate(report.createdAt)}</time>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy || selected?.id === report.id} type="button" className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold disabled:opacity-50" onClick={() => { setPreview(undefined); setSelected(report); setDecision('RESOLVED'); setReason(''); setError(false); setSaved(false); }}>Review</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {selected && (
        <AdminNotice title="Record the decision">
          <p className="break-all">Report {selected.id}</p>
          <div className="mt-2 rounded-lg bg-slate-50 p-3 whitespace-pre-wrap break-words">
            <p className="font-semibold">Reported content excerpt</p>
            {preview?.reportId !== selected.id ? <p role="status">Loading excerpt…</p>
              : preview.error ? <p role="alert">Could not load the excerpt.</p>
              : <p>{preview.excerpt ?? 'Content is no longer available.'}</p>}
          </div>
          <form className="mt-3 grid max-w-xl gap-3" onSubmit={record}>
            <label className="grid gap-1 font-medium">Decision
              <select value={decision} onChange={event => setDecision(event.target.value === 'DISMISSED' ? 'DISMISSED' : 'RESOLVED')} className="min-h-11 rounded-lg border border-slate-300 px-3">
                <option value="RESOLVED">Resolve</option><option value="DISMISSED">Dismiss</option>
              </select>
            </label>
            <label className="grid gap-1 font-medium">Decision reason
              <textarea required value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={3} className="rounded-lg border border-slate-300 p-3"/>
            </label>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy || !reason.trim()} className="min-h-11 rounded-lg bg-slate-900 px-4 font-semibold text-white disabled:opacity-60">{busy ? 'Recording…' : 'Record decision'}</button>
              <button type="button" disabled={busy} className="min-h-11 px-4 font-medium" onClick={() => setSelected(undefined)}>Cancel</button>
            </div>
            {error && <p role="alert" className="text-red-700">Decision was not saved. Refresh the queue before retrying.</p>}
          </form>
        </AdminNotice>
      )}
      {workspace && <AdminNotice title="Recent decisions (up to 50)">
        {workspace.journal.length === 0 ? <p>No decisions recorded.</p> : (
          <ul className="divide-y">
            {workspace.journal.map(entry => (
              <li className="py-3" key={entry.reportId}>
                <p className="font-semibold">{entry.decision === 'RESOLVED' ? 'Resolved' : 'Dismissed'} · <time dateTime={entry.actedAt}>{formatDate(entry.actedAt)}</time></p>
                <p className="whitespace-pre-wrap break-words">{entry.reason}</p>
                <p className="break-all text-xs">Report {entry.reportId} · Reviewer {entry.actorId}</p>
              </li>
            ))}
          </ul>
        )}
      </AdminNotice>}
    </section>
  );
}

export default function ModerationPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AdminPageHeader title="Platform moderation" description="Report content and, for authorized staff, review reports." />
      <ReportForm />
      <PlatformAdminBoundary hideWhenDenied><ModerationWorkspace /></PlatformAdminBoundary>
    </div>
  );
}

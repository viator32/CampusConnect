import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../../../services/api/ApiError';
import { AdminNotice } from './PlatformAdminBoundary';
import { platformModeration, type TargetType } from '../services/platformModeration';

export default function ReportForm() {
  const [search] = useSearchParams();
  const [targetType, setTargetType] = useState<TargetType>(search.get('targetType') === 'THREAD' ? 'THREAD' : 'POST');
  const [targetId, setTargetId] = useState(search.get('targetId') ?? '');
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'sent' | 'error' | 'unavailable'>('idle');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === 'busy' || !reason.trim()) return;
    setStatus('busy');
    try {
      await platformModeration.submit(targetType, targetId.trim(), reason.trim());
      setStatus('sent');
      setReason('');
    } catch (error) {
      setStatus(error instanceof ApiError && error.status === 404 ? 'unavailable' : 'error');
    }
  }

  return (
    <AdminNotice title="Report a post or discussion">
      <p>Reports go to the platform moderation team. Include only information needed to review this item.</p>
      <form className="mt-4 grid max-w-xl gap-3" onSubmit={submit}>
        <label className="grid gap-1 font-medium">Content type
          <select value={targetType} onChange={event => setTargetType(event.target.value === 'THREAD' ? 'THREAD' : 'POST')} className="min-h-11 rounded-lg border border-slate-300 px-3">
            <option value="POST">Post</option><option value="THREAD">Discussion thread</option>
          </select>
        </label>
        <label className="grid gap-1 font-medium">Content ID (from its link)
          <input required value={targetId} onChange={event => setTargetId(event.target.value)} maxLength={36} pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" className="min-h-11 rounded-lg border border-slate-300 px-3" />
        </label>
        <label className="grid gap-1 font-medium">Reason
          <textarea required value={reason} onChange={event => setReason(event.target.value)} rows={3} maxLength={1000} className="rounded-lg border border-slate-300 p-3" />
        </label>
        <button disabled={status === 'busy' || !reason.trim()} className="min-h-11 justify-self-start rounded-lg bg-slate-900 px-4 font-semibold text-white disabled:opacity-60">
          {status === 'busy' ? 'Submitting…' : 'Submit report'}
        </button>
      </form>
      {status === 'sent' && <p role="status" className="mt-3">Your report has been received.</p>}
      {status === 'error' && <p role="alert" className="mt-3 text-red-700">Could not submit the report. Check the content ID and try again.</p>}
      {status === 'unavailable' && <p role="alert" className="mt-3 text-red-700">That item is not available for reporting.</p>}
    </AdminNotice>
  );
}

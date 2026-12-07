import React from 'react';
import { CalendarDays, CircleAlert } from 'lucide-react';

export default function EventLoadState({ kind, message, retry }: {
  kind: 'loading' | 'empty' | 'error';
  message: string;
  retry?: () => void;
}) {
  const Icon = kind === 'error' ? CircleAlert : CalendarDays;
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center sm:p-10">
      <Icon aria-hidden="true" className="mx-auto mb-3 h-7 w-7 text-slate-500" />
      <p className="text-sm font-medium text-slate-700" role={kind === 'error' ? 'alert' : 'status'}>
        {message}
      </p>
      {retry && <button type="button" onClick={retry}
        className="mt-4 rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
        Try again
      </button>}
    </div>
  );
}

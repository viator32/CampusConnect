import React from 'react';
import { hasStarted } from './display';
import type { PublicEvent } from './types';

export function eventIsOpen(event: PublicEvent) {
  return event.status === 'SCHEDULED' && !hasStarted(event);
}

export default function PublicEventStatus({ event }: { event: PublicEvent }) {
  const status = event.status === 'CANCELLED'
    ? { label: 'Cancelled', theme: 'bg-red-100 text-red-900' }
    : eventIsOpen(event)
      ? { label: 'Registration open', theme: 'bg-teal-100 text-teal-900' }
      : { label: 'Registration closed', theme: 'bg-slate-100 text-slate-700' };

  return <span className={'inline-flex rounded-full px-3 py-1 text-xs font-semibold ' + status.theme}>
    {status.label}
  </span>;
}

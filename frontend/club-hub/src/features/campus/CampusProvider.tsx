import React, { createContext, useContext, useEffect, useState } from 'react';
import { clientApi } from '../../services/api';
import { parseCampusMetadata, type CampusMetadata } from './campusMetadata';

type CampusState =
  | { status: 'loading' | 'error'; metadata: null }
  | { status: 'ready'; metadata: CampusMetadata };

const CampusContext = createContext<CampusState & { retry: () => void }>({
  status: 'loading',
  metadata: null,
  retry: () => {},
});

export function CampusProvider({ children }: { children: React.ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [campus, setCampus] = useState<CampusState>({ status: 'loading', metadata: null });

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setCampus({ status: 'error', metadata: null });
    }, 8000);
    // Public metadata must not send a bearer token or invalidate an existing session.
    fetch(`${clientApi.baseUrl}/campus-config`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Campus settings unavailable');
        return parseCampusMetadata(await response.json());
      })
      .then(metadata => {
        if (!controller.signal.aborted) {
          document.title = metadata.platformName;
          setCampus({ status: 'ready', metadata });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCampus({ status: 'error', metadata: null });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  const retry = () => {
    setCampus({ status: 'loading', metadata: null });
    setAttempt(previous => previous + 1);
  };

  return <CampusContext.Provider value={{ ...campus, retry }}>{children}</CampusContext.Provider>;
}

export function useCampus() {
  return useContext(CampusContext);
}

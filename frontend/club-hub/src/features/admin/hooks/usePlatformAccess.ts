import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { platformModeration } from '../services/platformModeration';

type AccessState = 'loading' | 'denied' | 'allowed' | 'error';

export function usePlatformAccess() {
  const { token } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ token: string; attempt: number; status: AccessState }>();
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const update = (status: AccessState) => {
      if (!controller.signal.aborted) setResult({ token, attempt, status });
    };
    void platformModeration.capabilities(controller.signal)
      .then(value => update(value.platformAdministrator === true ? 'allowed' : 'denied'))
      .catch(() => update('error'));
    return () => controller.abort();
  }, [token, attempt]);
  const status = !token ? 'denied' : result?.token === token && result.attempt === attempt ? result.status : 'loading';
  return { status, retry: () => setAttempt(value => value + 1) };
}

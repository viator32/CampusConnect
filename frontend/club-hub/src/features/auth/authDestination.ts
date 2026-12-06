import type { Path } from 'react-router-dom';

export type AuthNavigationState = {
  from?: Partial<Path>;
  flash?: { type?: string; message?: string };
};

export function getAuthDestination(state: AuthNavigationState | null): Path | undefined {
  const from = state?.from;
  const pathname = from?.pathname;
  if (!from || typeof pathname !== 'string' || !pathname.startsWith('/') ||
      pathname.startsWith('//') || /[\\?#\s]/.test(pathname) ||
      /^\/(login|register)\/?$/i.test(pathname)) {
    return undefined;
  }
  return {
    pathname,
    search: typeof from.search === 'string' && from.search.startsWith('?') ? from.search : '',
    hash: typeof from.hash === 'string' && from.hash.startsWith('#') ? from.hash : '',
  };
}

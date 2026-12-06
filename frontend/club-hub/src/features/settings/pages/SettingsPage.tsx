import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, LogOut, UserRound } from 'lucide-react';
import Button from '../../../components/Button';
import { useAuth } from '../../auth/hooks/useAuth';
import { useProfile } from '../../profile/hooks/useProfile';

export default function SettingsPage() {
  const { user, refresh } = useProfile();
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const pendingAction = useRef(false);

  const reload = async () => {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setError('');
    setRefreshing(true);
    try {
      await refresh();
    } catch {
      setError('Account details could not be loaded. Please try again.');
    } finally {
      pendingAction.current = false;
      setRefreshing(false);
    }
  };

  const signOut = async () => {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setError('');
    setPending(true);
    try {
      await logout();
    } catch {
      setError('Could not sign out. Please try again.');
    } finally {
      pendingAction.current = false;
      setPending(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-orange-800">CAMPUSCONNECT</p>
        <h1 className="mt-1 text-3xl font-bold text-gray-900">Account settings</h1>
        <p className="mt-2 text-sm text-gray-600">Manage your profile and your session on this device.</p>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <section aria-labelledby="account-identity-heading" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <h2 id="account-identity-heading" className="font-semibold text-gray-900">Account details</h2>
        {user ? (
          <dl className="mt-3 space-y-3">
            <div>
              <dt className="text-sm text-gray-600">Sign-in email</dt>
              <dd className="break-all font-medium text-gray-900">{user.email || 'Not available'}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-600">Display name</dt>
              <dd className="break-words font-medium text-gray-900">{user.name || 'Not set'}</dd>
            </div>
          </dl>
        ) : (
          <div className="mt-2">
            <p className="text-sm text-gray-600">Account details are not loaded.</p>
            <Button className="mt-2" type="button" variant="outline" onClick={reload} disabled={refreshing || pending}>
              {refreshing ? 'Loading…' : 'Load account details'}
            </Button>
          </div>
        )}
        <Link to="/profile" className="mt-4 flex min-h-11 items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-600">
          <UserRound size={18} aria-hidden="true" />
          <span className="flex-1">Edit profile and interests</span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </section>

      <section aria-labelledby="account-session-heading" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <h2 id="account-session-heading" className="font-semibold text-gray-900">Session</h2>
        <p className="mt-2 text-sm text-gray-600">Sign out in this browser. You can sign back in with your existing account.</p>
        <Button className="mt-4 min-h-11 w-full gap-2 sm:w-auto" type="button" variant="outline" onClick={signOut} disabled={pending || refreshing}>
          <LogOut size={18} aria-hidden="true" />
          {pending ? 'Signing out…' : 'Sign out'}
        </Button>
      </section>
    </main>
  );
}

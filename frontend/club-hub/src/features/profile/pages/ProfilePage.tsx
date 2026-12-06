import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';
import Button from '../../../components/Button';
import { Subject, Preference, User } from '../types';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const fieldClass = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-600';
type Draft = Pick<User, 'name' | 'description' | 'subject' | 'preferences'>;

const formatEnum = (value: string) => value.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function ProfilePage() {
  const { user, updateUser, updateAvatar, refresh } = useProfile();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [busy, setBusy] = useState<'profile' | 'avatar' | 'load' | null>(null);
  const actionPending = useRef(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const run = async (target: NonNullable<typeof busy>, operation: () => Promise<void>, error: string) => {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(target);
    setNotice(null);
    try {
      await operation();
    } catch {
      setNotice({ type: 'error', message: error });
    } finally {
      actionPending.current = false;
      setBusy(null);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !draft) return;
    const name = draft.name.trim();
    if (!name) {
      setNotice({ type: 'error', message: 'Enter a display name.' });
      return;
    }
    await run('profile', async () => {
      await updateUser({ ...user, ...draft, name });
      setDraft(null);
      setNotice({ type: 'success', message: 'Profile saved.' });
    }, 'Could not save your profile. Your changes are still here; try again.');
  };

  const upload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !avatar) return;
    const form = event.currentTarget;
    await run('avatar', async () => {
      await updateAvatar(avatar);
      setAvatar(null);
      form.reset();
      setNotice({ type: 'success', message: 'Avatar updated.' });
    }, 'Could not upload the avatar. Choose another image or try again.');
  };

  return (
    <main className="mx-auto max-w-2xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">My profile</h1>
          <p className="mt-2 text-sm text-gray-600">Update the information shown on your CampusConnect profile.</p>
        </div>
        <Link to="/settings" className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-orange-600">Account settings</Link>
      </header>

      {notice && (
        <p role={notice.type === 'error' ? 'alert' : 'status'} className={notice.type === 'error' ? 'rounded-lg bg-red-50 p-3 text-sm text-red-800' : 'rounded-lg bg-green-50 p-3 text-sm text-green-800'}>
          {notice.message}
        </p>
      )}

      {!user ? (
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">Profile details are not loaded.</p>
          <Button type="button" variant="outline" className="mt-2" disabled={busy !== null} onClick={() => run('load', refresh, 'Could not load your profile. Please try again.')}>
            {busy === 'load' ? 'Loading…' : 'Load profile'}
          </Button>
        </section>
      ) : (
        <>
          <section aria-labelledby="avatar-heading" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 id="avatar-heading" className="font-semibold text-gray-900">Profile photo</h2>
            <form onSubmit={upload} className="mt-3 flex flex-wrap items-start gap-4">
              {user.avatar ? <img src={user.avatar} alt="" className="size-20 rounded-full object-cover" /> : <div aria-hidden="true" className="flex size-20 items-center justify-center rounded-full bg-orange-50 text-2xl font-bold text-orange-800">{user.name.slice(0, 1).toUpperCase() || '?'}</div>}
              <div className="min-w-0 flex-1 space-y-2">
                <label htmlFor="profile-avatar" className="block text-sm font-medium text-gray-800">Choose an image</label>
                <input id="profile-avatar" type="file" accept={IMAGE_TYPES.join(',')} disabled={busy !== null} onChange={(event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0] ?? null;
                  if (file && !IMAGE_TYPES.includes(file.type)) {
                    input.value = '';
                    setAvatar(null);
                    setNotice({ type: 'error', message: 'Choose a JPEG, PNG, WebP or GIF image.' });
                  } else {
                    setAvatar(file);
                    setNotice(null);
                  }
                }} className="block w-full text-sm file:mr-2 file:rounded-md file:border-0 file:bg-gray-100 file:px-2 file:py-2" />
                <Button type="submit" variant="outline" disabled={!avatar || busy !== null}>{busy === 'avatar' ? 'Uploading…' : 'Upload photo'}</Button>
              </div>
            </form>
          </section>

          <section aria-labelledby="profile-details-heading" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="profile-details-heading" className="font-semibold text-gray-900">Profile details</h2>
              {!draft && <Button type="button" variant="outline" onClick={() => {
                setNotice(null);
                setDraft({ name: user.name, description: user.description, subject: user.subject, preferences: user.preferences });
              }} disabled={busy !== null}>Edit profile</Button>}
            </div>

            {draft ? (
              <form className="mt-4" onSubmit={save}>
                <fieldset disabled={busy !== null} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium" htmlFor="profile-name">Display name</label>
                    <input id="profile-name" type="text" required className={fieldClass} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium" htmlFor="profile-description">Bio</label>
                    <textarea id="profile-description" rows={3} className={fieldClass} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium" htmlFor="profile-subject">Subject</label>
                    <select id="profile-subject" className={fieldClass} value={draft.subject} onChange={event => setDraft({ ...draft, subject: event.target.value as Subject })}>
                      <option value={Subject.NONE}>Not selected</option>
                      {Object.values(Subject).filter(value => value !== Subject.NONE).map(value => <option key={value} value={value}>{formatEnum(value)}</option>)}
                    </select>
                  </div>
                  <fieldset>
                    <legend className="text-sm font-medium">Interests</legend>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {Object.values(Preference).filter(value => value !== Preference.NONE).map(value => (
                        <label key={value} className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm">
                          <input type="checkbox" checked={draft.preferences.includes(value)} onChange={event => setDraft({
                            ...draft,
                            preferences: event.target.checked ? [...draft.preferences, value] : draft.preferences.filter(item => item !== value),
                          })} />
                          {formatEnum(value)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit">{busy === 'profile' ? 'Saving…' : 'Save profile'}</Button>
                    <Button type="button" variant="outline" onClick={() => { setDraft(null); setNotice(null); }}>Cancel</Button>
                  </div>
                </fieldset>
              </form>
            ) : (
              <dl className="mt-4 space-y-4 text-sm">
                <div><dt className="font-medium text-gray-600">Display name</dt><dd className="mt-1 break-words text-gray-900">{user.name || 'Not set'}</dd></div>
                <div><dt className="font-medium text-gray-600">Bio</dt><dd className="mt-1 whitespace-pre-wrap break-words text-gray-900">{user.description || 'No bio yet'}</dd></div>
                <div><dt className="font-medium text-gray-600">Subject</dt><dd className="mt-1 text-gray-900">{user.subject === Subject.NONE ? 'Not selected' : formatEnum(user.subject)}</dd></div>
                <div><dt className="font-medium text-gray-600">Interests</dt><dd className="mt-2 flex flex-wrap gap-2 text-gray-900">{user.preferences.length ? user.preferences.map(value => <span key={value} className="rounded-full bg-gray-100 px-3 py-1">{formatEnum(value)}</span>) : 'No interests selected'}</dd></div>
              </dl>
            )}
          </section>
          <section aria-labelledby="profile-activity-heading" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 id="profile-activity-heading" className="font-semibold text-gray-900">Activity</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div><dt className="text-sm text-gray-600">Clubs joined</dt><dd className="text-xl font-semibold text-orange-800">{user.clubsJoined}</dd></div>
              <div><dt className="text-sm text-gray-600">Events attended</dt><dd className="text-xl font-semibold text-orange-800">{user.eventsAttended}</dd></div>
            </dl>
          </section>
        </>
      )}
    </main>
  );
}

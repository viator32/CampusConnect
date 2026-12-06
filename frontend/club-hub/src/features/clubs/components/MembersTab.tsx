import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Grid, List } from 'lucide-react';
import type { Club, Member, Role } from '../types';
import { clubService } from '../services/ClubService';
import Avatar from '../../../components/Avatar';
import { useProfile } from '../../profile/hooks/useProfile';

const ROLE_LABELS: Record<Role, string> = {
  MEMBER: 'Member',
  MODERATOR: 'Moderator',
  ADMIN: 'Club admin',
};
const ROLE_COLORS: Record<Role, string> = {
  ADMIN: 'bg-red-100 text-red-800',
  MODERATOR: 'bg-blue-100 text-blue-800',
  MEMBER: 'bg-green-100 text-green-800',
};
const ROLES = ['MEMBER', 'MODERATOR', 'ADMIN'] as const;

interface MembersTabProps {
  club: Club;
  onUpdate?: (updated: Member[]) => void;
  currentUserRole?: Role;
}

export default function MembersTab({ club, onUpdate, currentUserRole }: MembersTabProps) {
  const { user } = useProfile();
  const members = club.members_list;
  const canManage = currentUserRole === 'ADMIN' && !!user;
  const [view, setView] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<{ memberId: Member['id']; role: Role } | null>(null);
  const [savingMember, setSavingMember] = useState<Member['id'] | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const saving = useRef(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter(m =>
      m.name.toLowerCase().includes(q) || ROLE_LABELS[m.role].toLowerCase().includes(q)
    );
  }, [members, search]);
  const adminCount = members.filter(member => member.role === 'ADMIN').length;

  async function saveRole(target: Member, role: Role) {
    if (!canManage || saving.current || role === target.role || String(target.userId) === String(user?.id)) return;
    if (target.role === 'ADMIN' && adminCount <= 1) return;
    saving.current = true;
    setSavingMember(target.id);
    setFeedback(null);
    try {
      await clubService.updateMemberRole(club.id, target.id, role);
      onUpdate?.(members.map(member => member.id === target.id ? { ...member, role } : member));
      setDraft(null);
      setFeedback({ error: false, message: `${target.name} is now a ${ROLE_LABELS[role].toLowerCase()}.` });
    } catch {
      setFeedback({ error: true, message: 'Could not save this role. The roster was not changed here. Refresh the club if permissions have changed, then try again.' });
    } finally {
      saving.current = false;
      setSavingMember(null);
    }
  }

  return (
    <section aria-labelledby="member-roster-title" className="space-y-4">
      <div>
        <h2 id="member-roster-title" className="text-lg font-semibold text-gray-900">Member roster</h2>
        <p className="text-sm text-gray-600">
          {canManage
            ? 'Club admins manage this roster. Moderators manage events and content, not member roles.'
            : 'Club roles apply to this club only. Only club admins can change member roles.'}
        </p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="min-w-0 max-w-sm flex-1 text-sm font-medium text-gray-700">
          Search members
          <input
            type="search"
            placeholder="Name or role"
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="mt-1 block w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-orange-500"
          />
        </label>
        <div aria-label="Roster layout" className="flex items-center gap-2">
          {(['list', 'grid'] as const).map(layout => {
            const Icon = layout === 'list' ? List : Grid;
            return (
              <button
                key={layout} type="button" aria-label={`Show as ${layout}`} aria-pressed={view === layout}
                onClick={() => setView(layout)}
                className={`rounded-lg p-2 ${view === layout ? 'bg-orange-100 text-orange-700' : 'hover:bg-gray-100'}`}
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
              </button>
            );
          })}
        </div>
      </div>
      {feedback && (
        <p role={feedback.error ? 'alert' : 'status'} className={`rounded-lg p-3 text-sm ${feedback.error ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'}`}>
          {feedback.message}
        </p>
      )}
      <p className="text-sm text-gray-600">{filtered.length} of {members.length} members</p>
      {filtered.length === 0 && (
        <p className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-600">
          {members.length === 0 ? 'There are no members in this roster yet.' : 'No members match your search.'}
        </p>
      )}
      <ul className={view === 'grid' ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-2'}>
        {filtered.map(member => {
          const isSelf = String(member.userId) === String(user?.id);
          const editable = canManage && !isSelf && !(member.role === 'ADMIN' && adminCount <= 1);
          const selectedRole = draft?.memberId === member.id ? draft.role : member.role;
          return (
            <li key={member.id} className="min-w-0 rounded-xl border border-gray-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link to={`/users/${member.userId}`} className="flex min-w-0 items-center gap-2 font-medium text-gray-900 hover:underline">
                  <Avatar avatar={member.avatar} size={32} />
                  <span className="break-all">{member.name}{isSelf ? ' (you)' : ''}</span>
                </Link>
                <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${ROLE_COLORS[member.role]}`}>
                  {ROLE_LABELS[member.role]}
                </span>
              </div>
              {editable && (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs font-medium text-gray-700">
                    Role for {member.name}
                    <select
                      value={selectedRole} disabled={savingMember !== null}
                      onChange={event => {
                        setDraft({ memberId: member.id, role: event.target.value as Role });
                        setFeedback(null);
                      }}
                      className="mt-1 block w-full rounded-md border border-gray-300 px-2 py-2 text-sm"
                    >
                      {ROLES.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
                    </select>
                  </label>
                  {selectedRole !== member.role && (
                    <button
                      type="button" disabled={savingMember !== null}
                      onClick={() => void saveRole(member, selectedRole)}
                      className="rounded-md bg-orange-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                    >
                      {savingMember === member.id ? 'Saving…' : 'Save role'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

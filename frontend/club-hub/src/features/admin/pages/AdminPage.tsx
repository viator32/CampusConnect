import { Link } from 'react-router-dom';
import { ChartNoAxesColumn, Flag, Users } from 'lucide-react';
import PlatformAdminBoundary, { AdminNotice, AdminPageHeader } from '../components/PlatformAdminBoundary';

const sections = [
  { to: '/admin/users', title: 'User management', detail: 'Platform roles and account status.', Icon: Users, live: false },
  { to: '/admin/moderation', title: 'Moderation', detail: 'Review reports and see the decision journal.', Icon: Flag, live: true },
  { to: '/admin/analytics', title: 'Platform analytics', detail: 'Aggregate campus and event activity.', Icon: ChartNoAxesColumn, live: false },
];

export default function AdminPage() {
  return (
    <PlatformAdminBoundary>
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminPageHeader title="Platform administration" description="Platform-wide operations, separate from club management." />
        <AdminNotice title="Moderation is available">
          Decisions are recorded in the journal. User management and analytics are not connected.
        </AdminNotice>
        <nav aria-label="Platform administration sections" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map(({ to, title, detail, Icon, live }) => (
            <Link key={to} to={to} className="group min-h-28 rounded-xl border border-slate-200 bg-white p-4 hover:border-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
              <Icon aria-hidden="true" className="h-5 w-5 text-orange-700" />
              <span className="mt-2 block font-semibold text-slate-900 group-hover:underline">{title}</span>
              <span className="mt-1 block text-sm text-slate-600">{detail}</span>
              <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{live ? 'Available' : 'Not connected'}</span>
            </Link>
          ))}
        </nav>
      </div>
    </PlatformAdminBoundary>
  );
}

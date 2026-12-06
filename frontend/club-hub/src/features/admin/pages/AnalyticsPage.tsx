import PlatformAdminBoundary, { AdminNotice, AdminPageHeader } from '../components/PlatformAdminBoundary';

export default function AnalyticsPage() {
  return (
    <PlatformAdminBoundary>
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminPageHeader title="Platform analytics" description="Aggregate campus and event activity." back />
        <AdminNotice title="Analytics is not connected">
          No live measurements are available in this workspace.
        </AdminNotice>
      </div>
    </PlatformAdminBoundary>
  );
}

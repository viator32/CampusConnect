import PlatformAdminBoundary, { AdminNotice, AdminPageHeader } from '../components/PlatformAdminBoundary';

export default function ModerationPage() {
  return (
    <PlatformAdminBoundary>
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminPageHeader title="Platform moderation" description="Campus-wide reporting and review." back />
        <AdminNotice title="Moderation is not connected">
          Platform reports cannot be reviewed or closed here. This does not indicate that there are no reports.
        </AdminNotice>
      </div>
    </PlatformAdminBoundary>
  );
}

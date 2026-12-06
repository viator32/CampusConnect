import PlatformAdminBoundary, { AdminNotice, AdminPageHeader } from '../components/PlatformAdminBoundary';

export default function ManageUsersPage() {
  return (
    <PlatformAdminBoundary>
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminPageHeader title="User management" description="Platform-wide roles and account controls." back />
        <AdminNotice title="User management is not connected">
          No users, roles or account status changes are managed from this screen. Club membership is managed on the club’s page.
        </AdminNotice>
      </div>
    </PlatformAdminBoundary>
  );
}

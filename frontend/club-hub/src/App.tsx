import React from 'react';
import AppRoutes from './routes';
import { CampusProvider } from './features/campus/CampusProvider';
import { ProfileProvider } from './features/profile/hooks/useProfile';
import { AuthProvider } from './features/auth/hooks/useAuth';

/** Root component wiring providers and routes. */
export default function App() {
  return (
    <CampusProvider>
      <AuthProvider>
        <ProfileProvider>
          <AppRoutes />
        </ProfileProvider>
      </AuthProvider>
    </CampusProvider>
  );
}

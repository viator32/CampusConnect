import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { TrendingUp, CalendarDays, Flag, Home, Bookmark, Users, Bell, Settings,
  HelpCircle, Shield, Menu, X, LogOut, UserRound } from 'lucide-react';
import { useProfile } from '../features/profile/hooks/useProfile';
import { useAuth } from '../features/auth/hooks/useAuth';
import Avatar from '../components/Avatar';
import CampusBrand from '../features/campus/CampusBrand';
import { usePlatformAccess } from '../features/admin/hooks/usePlatformAccess';
import { NOTIFICATIONS_CHANGED, notificationsService } from '../features/notifications/services/NotificationsService';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700';
const navItem = 'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium';
const activeClass = 'bg-orange-50 text-orange-800';
const inactiveClass = 'text-gray-700 hover:bg-gray-100';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useProfile();
  const { token, logout } = useAuth();
  const { status: platformAccess } = usePlatformAccess();
  const isPublicEvents = location.pathname === '/events' || location.pathname.startsWith('/events/');
  const drawer = useRef<HTMLDialogElement>(null);
  const [unreadFor, setUnreadFor] = useState<string | null>(null);
  const unreadNotices = !!token && unreadFor === token;

  useEffect(() => {
    if (!token) {
      setUnreadFor(null);
      return;
    }
    let pending: AbortController | null = null;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      pending?.abort();
      const request = new AbortController();
      pending = request;
      notificationsService.hasUnread(request.signal).then(result => {
        if (!request.signal.aborted) setUnreadFor(result?.hasUnread === true ? token : null);
      }).catch(() => { /* Keep the last known state; the inbox handles errors separately. */ });
    };
    const initial = window.setTimeout(refresh, 0);
    const interval = window.setInterval(refresh, 45_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      pending?.abort();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [token]);


  useEffect(() => { drawer.current?.close(); }, [location.key]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const onResize = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener('change', onResize);
    return () => desktop.removeEventListener('change', onResize);
  }, []);

  if (['/login', '/register'].includes(location.pathname)) {
    return <>{children}</>;
  }

  if (!token && isPublicEvents) {
    return (
      <div className="min-h-dvh bg-slate-50 pb-[env(safe-area-inset-bottom)]">
        <header className="border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-8">
            <Link to="/events" aria-label="Campus events home" className={`min-w-0 rounded-sm ${focus}`}>
              <CampusBrand compact />
            </Link>
            <Link to="/login" state={{ from: location }}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 ${focus}`}>
              Sign in
            </Link>
          </div>
        </header>
        {children}
      </div>
    );
  }

  const sidebarItems = [
    { path: '/events', label: 'This week', icon: CalendarDays },
    { path: '/explore', label: 'Explore', icon: TrendingUp },
    { path: '/feed', label: 'Feed', icon: Home },
    { path: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
    { path: '/my-clubs', label: 'My Clubs', icon: Users },
    { path: '/notifications', label: 'Notifications', icon: Bell },
    { path: '/settings', label: 'Settings', icon: Settings },
    { path: '/support', label: 'Support & Feedback', icon: HelpCircle },
    ...(token ? [{ path: '/admin/moderation', label: 'Report content', icon: Flag }] : []),
    ...(platformAccess === 'allowed' ? [{ path: '/admin', label: 'Admin', icon: Shield }] : []),
  ];

  const tabs = [
    { path: '/events', label: 'Events', icon: CalendarDays },
    { path: '/feed', label: 'Feed', icon: Home },
    { path: '/my-clubs', label: 'Clubs', icon: Users },
    { path: '/profile', label: 'Profile', icon: UserRound },
  ];

  const isActive = (path: string) => path === '/events' ? isPublicEvents : location.pathname === path;
  const handleLogout = async () => {
    drawer.current?.close();
    await logout();
    navigate('/login');
  };

  const links = sidebarItems.map(({ path, label, icon: Icon }) => (
    <Link key={path} to={path} aria-current={isActive(path) ? 'page' : undefined}
      aria-label={path === '/notifications' && unreadNotices ? 'Notifications, unread updates' : undefined}
      className={`${navItem} ${isActive(path) ? activeClass : inactiveClass} ${focus}`}>
      <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
      {label}
      {path === '/notifications' && unreadNotices && <span aria-hidden="true" className="ml-auto h-2.5 w-2.5 rounded-full bg-orange-700" />}
    </Link>
  ));
  const profileLinks = user && (
    <div className="space-y-1 border-t border-gray-200 p-3">
      <Link to="/profile" aria-current={isActive('/profile') ? 'page' : undefined}
        className={`${navItem} ${isActive('/profile') ? activeClass : inactiveClass} ${focus}`}>
        <Avatar avatar={user.avatar} size={32} />
        <span className="truncate">{user.name}</span>
      </Link>
      <button type="button" onClick={handleLogout} className={`${navItem} w-full text-red-700 hover:bg-red-50 ${focus}`}>
        <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" /> Logout
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-gray-50 md:flex md:h-dvh md:overflow-hidden">
      <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-gray-200 bg-white md:flex lg:w-64">
        <div className="p-5"><CampusBrand /></div>
        <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 pb-3">{links}</nav>
        {profileLinks}
      </aside>

      <div className="min-w-0 flex-1 md:flex md:flex-col">
        <header className="border-b border-gray-200 bg-white pt-[env(safe-area-inset-top)] md:hidden">
          <div className="flex min-h-14 items-center justify-between gap-2 px-3">
            <Link to="/events" aria-label="Campus events home" className={`min-w-0 rounded-sm ${focus}`}><CampusBrand compact /></Link>
            <div className="flex shrink-0 items-center">
              <Link to="/notifications" aria-label={unreadNotices ? "Notifications, unread updates" : "Notifications"}
                className={`relative grid h-11 w-11 place-items-center rounded-lg ${inactiveClass} ${focus}`}>
                <Bell aria-hidden="true" className="h-5 w-5" />
                {unreadNotices && <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-orange-700 ring-2 ring-white" />}
              </Link>
              <button type="button" aria-label="Open menu" aria-haspopup="dialog" aria-controls="mobile-menu"
                className={`grid h-11 w-11 place-items-center rounded-lg ${inactiveClass} ${focus}`}
                onClick={() => drawer.current?.showModal()}>
                <Menu aria-hidden="true" className="h-6 w-6" />
              </button>
            </div>
          </div>
        </header>

        <div className={`min-w-0 pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:flex-1 md:overflow-auto md:pb-0 ${isPublicEvents ? 'bg-slate-50' : 'px-3 pt-4 sm:px-4 md:p-6'}`}>
          {children}
        </div>
      </div>

      <nav id="mobile-quick-navigation" aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:hidden">
        {tabs.map(({ path, label, icon: Icon }) => (
          <Link key={path} to={path} aria-current={isActive(path) ? 'page' : undefined}
            className={`flex min-h-[3.5rem] flex-col items-center justify-center gap-1 px-1 text-center text-xs font-semibold focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-orange-700 ${isActive(path) ? activeClass : inactiveClass}`}>
            <Icon aria-hidden="true" className="h-5 w-5" />
            {label}
          </Link>
        ))}
      </nav>

      <dialog id="mobile-menu" ref={drawer} aria-labelledby="mobile-menu-title"
        onClick={event => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          if (event.clientX > box.right || event.clientX < box.left) event.currentTarget.close();
        }}
        className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-72 max-w-[88vw] overflow-y-auto overscroll-contain bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-xl backdrop:bg-black/40">
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <h2 id="mobile-menu-title" className="font-bold text-gray-950">Campus menu</h2>
          <button type="button" autoFocus aria-label="Close menu"
            className={`grid h-11 w-11 place-items-center rounded-lg ${inactiveClass} ${focus}`}
            onClick={() => drawer.current?.close()}>
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Campus navigation" className="space-y-1 px-3 pb-3">{links}</nav>
        {profileLinks}
      </dialog>
    </div>
  );
}

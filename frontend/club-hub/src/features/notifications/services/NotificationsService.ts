import { BaseService } from '../../../services/BaseService';

export interface EventNotification {
  id: string;
  kind: 'RESCHEDULED' | 'CANCELLED' | 'LOCATION_CHANGED';
  eventId: string;
  clubId: string | null;
  publicEvent: boolean | null;
  location: string | null;
  title: string | null;
  date: string | null;
  time: string | null;
  createdAt: string;
  read: boolean;
}

export const NOTIFICATIONS_CHANGED = "campus:notifications-changed";

export class NotificationsService extends BaseService {
  getAll(): Promise<EventNotification[]> {
    return this.api.request('/notifications');
  }

  hasUnread(signal?: AbortSignal): Promise<{ hasUnread: boolean }> {
    return this.api.request('/notifications/unread', { signal, cache: 'no-store' });
  }

  async markAsRead(id: string): Promise<void> {
    await this.api.request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  }
}

export const notificationsService = new NotificationsService();

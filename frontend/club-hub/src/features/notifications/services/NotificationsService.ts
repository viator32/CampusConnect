import { BaseService } from '../../../services/BaseService';

export interface EventNotification {
  id: string;
  kind: 'RESCHEDULED' | 'CANCELLED';
  title: string;
  date: string | null;
  time: string | null;
  createdAt: string;
  read: boolean;
}

export class NotificationsService extends BaseService {
  getAll(): Promise<EventNotification[]> {
    return this.api.request('/notifications');
  }

  markAsRead(id: string): Promise<void> {
    return this.api.request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
  }
}

export const notificationsService = new NotificationsService();

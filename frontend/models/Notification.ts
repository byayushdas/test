import { backendRequest } from '../lib/backendApi';
import type { NotificationType, TableRow } from '../types/database';
import { createBackendModel } from './_base';

export type { NotificationType };

export type Notification = TableRow<'notifications'>;

export const NotificationModel = {
  ...createBackendModel<any>('/api/v1/notifications'),

  findByUserId(userId: string) {
    return backendRequest<any[]>(
      `/api/v1/notifications?userId=${encodeURIComponent(userId)}`
    );
  },

  markAsRead(id: string) {
    return backendRequest(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PUT',
    });
  },

  markAllAsRead(userId: string) {
    return backendRequest(
      `/api/v1/notifications/read-all?userId=${encodeURIComponent(userId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ userId }),
      }
    );
  },
};

export default NotificationModel;

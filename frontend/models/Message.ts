import { backendRequest } from '../lib/backendApi';
import type { TableRow } from '../types/database';
import { createBackendModel } from './_base';

export type Message = TableRow<'messages'>;

export const MessageModel = {
  ...createBackendModel<Message>('/api/v1/messages'),

  findInbox(userId: string) {
    return backendRequest<any[]>(
      `/api/v1/messages/inbox?userId=${encodeURIComponent(userId)}`
    );
  },

  findConversation(userAId: string, userBId: string): Promise<Message[]> {
    return backendRequest<Message[]>(
      `/api/v1/messages?userId=${encodeURIComponent(userAId)}&otherUserId=${encodeURIComponent(userBId)}`
    );
  },

  send(payload: { senderId: string; receiverId: string; content: string }): Promise<Message> {
    return backendRequest<Message>('/api/v1/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markAsRead(id: string): Promise<Message> {
    return backendRequest<Message>(`/api/v1/messages/${encodeURIComponent(id)}/read`, {
      method: 'PUT',
    });
  },
};

export default MessageModel;

import { backendRequest } from '../lib/backendApi';
import type { DeliveryStatus, EscrowStatus, TableRow } from '../types/database';
import { createBackendModel } from './_base';

export type { DeliveryStatus, EscrowStatus };

export type Order = TableRow<'orders'>;
export type OrderItem = TableRow<'order_items'>;
export type OrderStatusHistory = TableRow<'order_status_history'>;

export const OrderModel = {
  ...createBackendModel<any>('/api/v1/orders'),

  findByOrderNumber(orderNumber: string) {
    return this.findById(orderNumber);
  },

  findByUserId(userId: string) {
    return this.findAll({ query: { userId } });
  },

  checkout(payload: {
    buyerId: string;
    buyerRole: string;
    items: any[];
    paymentId?: string;
    deliveryAddress?: string;
  }) {
    return backendRequest<{ orderNumbers: string[] }>('/api/v1/orders/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateStatus(id: string, status: DeliveryStatus) {
    return backendRequest(`/api/v1/orders/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  },
};

export const OrderItemModel = {
  endpoint: '/api/v1/orders',

  async findByOrderId(orderId: string): Promise<OrderItem[]> {
    const order = await OrderModel.findById(orderId);
    return order?.items || [];
  },
};

export const OrderStatusHistoryModel = {
  endpoint: '/api/v1/orders',

  findByOrderId(orderId: string): Promise<OrderStatusHistory[]> {
    return backendRequest<OrderStatusHistory[]>(
      `/api/v1/orders/${encodeURIComponent(orderId)}/history`
    );
  },
};

export default OrderModel;

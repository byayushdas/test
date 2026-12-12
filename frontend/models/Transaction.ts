import { backendRequest } from '../lib/backendApi';
import type {
  FinancialTransactionStatus,
  FinancialTransactionType,
  PaymentStatus,
  TableRow,
} from '../types/database';

export type {
  PaymentStatus,
  FinancialTransactionType,
  FinancialTransactionStatus,
};

export type Payment = TableRow<'payments'>;
export type FinancialTransaction = TableRow<'financial_transactions'>;

export const PaymentModel = {
  endpoint: '/api/payments',

  createGatewayOrder(payload: { amount: number; currency?: string; receipt?: string }) {
    return backendRequest('/api/payments/create-order', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyGatewayPayment(payload: Record<string, any>) {
    return backendRequest('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  findByOrderId(orderId: string): Promise<Payment[]> {
    return backendRequest<Payment[]>(
      `/api/payments/order/${encodeURIComponent(orderId)}`
    );
  },
};

export const FinancialTransactionModel = {
  endpoint: '/api/v1/wallet/transactions',

  findByUserId(userId: string) {
    return backendRequest<any[]>(
      `/api/v1/wallet/transactions?userId=${encodeURIComponent(userId)}`
    );
  },
};

export default FinancialTransactionModel;

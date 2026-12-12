export * from './_base';
export * from './User';
export * from './Crop';
export * from './BatchCombination';
export * from './BatchHistory';
export * from './Request';
export * from './Transaction';
export * from './Rating';
export * from './Message';
export * from './Notification';

export const BACKEND_ENDPOINTS = {
  AUTH_SIGNUP: '/api/auth/signup',
  AUTH_LOGIN: '/api/auth/login',
  PROFILE: '/api/profile',
  PAYMENTS: '/api/payments',
  PRODUCTS: '/api/v1/products',
  BATCHES: '/api/v1/batches',
  ORDERS: '/api/v1/orders',
  WALLET_TRANSACTIONS: '/api/v1/wallet/transactions',
  NOTIFICATIONS: '/api/v1/notifications',
  MESSAGES: '/api/v1/messages',
  RATINGS: '/api/v1/ratings',
} as const;

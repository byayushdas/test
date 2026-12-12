import { backendRequest } from '../lib/backendApi';
import type { TableRow } from '../types/database';
import { createBackendModel } from './_base';

export type Rating = TableRow<'ratings'>;

export const RatingModel = {
  ...createBackendModel<Rating>('/api/v1/ratings'),

  findByRevieweeId(revieweeId: string): Promise<Rating[]> {
    return backendRequest<Rating[]>(
      `/api/v1/ratings?revieweeId=${encodeURIComponent(revieweeId)}`
    );
  },

  findByOrderId(orderId: string): Promise<Rating[]> {
    return backendRequest<Rating[]>(
      `/api/v1/ratings?orderId=${encodeURIComponent(orderId)}`
    );
  },

  submitRating(payload: {
    reviewerId: string;
    revieweeId: string;
    orderId: string;
    value: number;
    comment?: string;
  }): Promise<Rating> {
    return this.create(payload as any);
  },
};

export default RatingModel;

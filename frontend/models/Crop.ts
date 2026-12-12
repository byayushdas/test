import { backendRequest } from '../lib/backendApi';
import type { BatchStatus, SupplyChainStage, TableInsert, TableRow, TableUpdate } from '../types/database';
import { createBackendModel } from './_base';

export type { SupplyChainStage, BatchStatus };

export type Product = TableRow<'products'>;
export type ProductInsert = TableInsert<'products'>;
export type ProductUpdate = TableUpdate<'products'>;

export type Batch = TableRow<'batches'>;
export type BatchInsert = TableInsert<'batches'>;
export type BatchUpdate = TableUpdate<'batches'>;

export const ProductModel = {
  ...createBackendModel<Product, ProductInsert, ProductUpdate>('/api/v1/products'),

  findByCategory(category: string): Promise<Product[]> {
    return backendRequest<Product[]>(
      `/api/v1/products?category=${encodeURIComponent(category)}`
    );
  },
};

export const BatchModel = {
  ...createBackendModel<any, Record<string, any>, Record<string, any>>('/api/v1/batches'),

  findByBatchCode(batchCode: string) {
    return this.findById(batchCode);
  },

  findByOwner(ownerId: string, stage?: SupplyChainStage) {
    return this.findAll({ query: { ownerId, stage } });
  },

  findListed(stage?: SupplyChainStage) {
    return this.findAll({ query: { status: 'LISTED', stage } });
  },
};

export default BatchModel;

import { backendRequest } from '../lib/backendApi';
import type { TableRow } from '../types/database';

export type BatchLineage = TableRow<'batch_lineage'>;

export interface BatchLineageResponse {
  parents: BatchLineage[];
  children: BatchLineage[];
}

export const BatchLineageModel = {
  endpoint: '/api/v1/batches',

  async findByBatchId(batchId: string): Promise<BatchLineageResponse> {
    return backendRequest<BatchLineageResponse>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/lineage`
    );
  },

  async findParentsByChild(childBatchId: string): Promise<BatchLineage[]> {
    const res = await this.findByBatchId(childBatchId);
    return res.parents || [];
  },

  async findChildrenByParent(parentBatchId: string): Promise<BatchLineage[]> {
    const res = await this.findByBatchId(parentBatchId);
    return res.children || [];
  },
};

export default BatchLineageModel;

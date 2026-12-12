import { backendRequest } from '../lib/backendApi';
import type { BatchEventType, ProcessingStatus, TableRow } from '../types/database';

export type { BatchEventType, ProcessingStatus };

export type BatchEvent = TableRow<'batch_events'>;
export type ProcessingRecord = TableRow<'processing_records'>;

export const BatchEventModel = {
  endpoint: '/api/v1/batches',

  findByBatchId(batchId: string): Promise<BatchEvent[]> {
    return backendRequest<BatchEvent[]>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/events`
    );
  },
};

export const ProcessingRecordModel = {
  endpoint: '/api/v1/batches/processing-records',

  findAll(): Promise<ProcessingRecord[]> {
    return backendRequest<ProcessingRecord[]>('/api/v1/batches/processing-records');
  },

  findByProcessorId(processorId: string): Promise<ProcessingRecord[]> {
    return backendRequest<ProcessingRecord[]>(
      `/api/v1/batches/processing-records?processorId=${encodeURIComponent(processorId)}`
    );
  },
};

export default BatchEventModel;

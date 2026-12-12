import { backendRequest } from '../lib/backendApi';

export interface ListOptions {
  query?: Record<string, string | number | boolean | undefined>;
}

function buildQueryString(query?: Record<string, string | number | boolean | undefined>): string {
  if (!query) return '';
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  });
  const str = params.toString();
  return str ? `?${str}` : '';
}

/**
 * Creates a frontend model helper that sends requests to the Express backend
 * (which in turn reads/writes from Supabase).
 */
export function createBackendModel<TRow = any, TCreate = Partial<TRow>, TUpdate = Partial<TRow>>(
  basePath: string
) {
  const normalizedBase = basePath.startsWith('/') ? basePath : `/${basePath}`;

  return {
    endpoint: normalizedBase,

    request<T = any>(subPath = '', options: RequestInit = {}): Promise<T> {
      const path = subPath ? `${normalizedBase}${subPath.startsWith('/') ? subPath : `/${subPath}`}` : normalizedBase;
      return backendRequest<T>(path, options);
    },

    findAll(options: ListOptions = {}): Promise<TRow[]> {
      const qs = buildQueryString(options.query);
      return backendRequest<TRow[]>(`${normalizedBase}${qs}`);
    },

    findById(id: string): Promise<TRow | null> {
      return backendRequest<TRow | null>(`${normalizedBase}/${encodeURIComponent(id)}`).catch((err) => {
        if (err.message?.includes('404') || err.message?.toLowerCase().includes('not found')) {
          return null;
        }
        throw err;
      });
    },

    create(payload: TCreate): Promise<TRow> {
      return backendRequest<TRow>(normalizedBase, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateById(id: string, payload: TUpdate): Promise<TRow> {
      return backendRequest<TRow>(`${normalizedBase}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    deleteById(id: string): Promise<void> {
      return backendRequest<void>(`${normalizedBase}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}

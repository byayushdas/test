export function getBackendBaseUrl(): string {
  if (typeof window === 'undefined') {
    if (process.env.EXPRESS_BACKEND_URL) return process.env.EXPRESS_BACKEND_URL;
    if (process.env.NEXT_PUBLIC_BACKEND_URL) return process.env.NEXT_PUBLIC_BACKEND_URL;
    if (process.env.NEXTAUTH_URL) return process.env.NEXTAUTH_URL;
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
    return 'http://localhost:3000';
  }
  return process.env.NEXT_PUBLIC_BACKEND_URL || '';
}

/**
 * Sends a request to Next.js API routes (relative `/api/...` in the browser).
 * Automatically unwraps `{ success, data }` payloads when present.
 */
export async function backendRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const baseUrl = getBackendBaseUrl().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    cache: 'no-store',
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message = payload?.message || payload?.error || `Request failed (${res.status})`;
    throw new Error(message);
  }

  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data as T;
  }

  return payload as T;
}

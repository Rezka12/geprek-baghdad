const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Terjadi kesalahan. Coba lagi.';

export async function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (init.method && init.method !== 'GET') {
    if (!init.body || typeof init.body === 'string') headers.set('Content-Type', 'application/json');
    const token = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='));
    if (token) headers.set('X-XSRF-TOKEN', decodeURIComponent(token.slice(11)));
  }
  let response: Response;
  try {
    response = await fetch(base + path, { ...init, credentials: 'include', headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'Server tidak dapat dihubungi. Periksa koneksi Anda.');
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 419) window.dispatchEvent(new Event('session-ended'));
    const body = await response.json().catch(() => null);
    const first = Object.values(body?.errors ?? {}).flat()[0];
    throw new ApiError(response.status, typeof first === 'string' ? first : body?.message || 'Permintaan gagal. Coba lagi.');
  }
  return response;
}

export async function apiClient<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await request('/api' + path, init);
  return response.status === 204 ? undefined as T : response.json();
}

export const json = (method: string, data?: unknown): RequestInit => ({ method, body: data === undefined ? undefined : JSON.stringify(data) });

export async function download(path: string, fallback: string) {
  const response = await request('/api' + path);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)/)?.[1] ?? fallback;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

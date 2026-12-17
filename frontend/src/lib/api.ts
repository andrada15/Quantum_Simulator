// Talks to the optional backend (backend/app.py) through the /api proxy. Everything works without it;
// only signing in and saving code to your account need it.

export interface FileInfo { name: string; size: number; updated_at: string }

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...init });
  } catch {
    throw new ApiError(0, 'The account server is not running. Start it with the command in backend/README.md.');
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: any = null; try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    if ((res.status === 404 || res.status >= 500) && !body) throw new ApiError(0, 'The account server is not running. Start it with the command in backend/README.md.');
    const d = body?.detail;
    throw new ApiError(res.status, typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: any) => x.msg).join(' ') : 'Something went wrong (' + res.status + ').');
  }
  return body as T;
}

export const api = {
  me: () => call<{ username: string }>('/auth/me'),
  login: (username: string, password: string) => call<{ username: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  register: (username: string, password: string) => call<{ username: string }>('/auth/register', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => call<void>('/auth/logout', { method: 'POST' }),
  files: () => call<FileInfo[]>('/files'),
  readFile: (name: string) => call<{ name: string; content: string; updated_at: string }>('/files/' + encodeURIComponent(name)),
  saveFile: (name: string, content: string) => call<FileInfo>('/files/' + encodeURIComponent(name), { method: 'PUT', body: JSON.stringify({ content }) }),
  deleteFile: (name: string) => call<void>('/files/' + encodeURIComponent(name), { method: 'DELETE' }),
};

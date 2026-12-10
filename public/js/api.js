export const state = {
  user: null,
  counts: { unread: 0, chats: 0, documents: 0, certificates: 0 },
  publicStats: null
};

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {}
  };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new ApiError(0, 'Не удалось связаться с сервером');
  }
  if (raw) return response;
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      state.user = null;
      window.dispatchEvent(new CustomEvent('lms:unauthorized'));
    }
    throw new ApiError(response.status, payload?.error || 'Ошибка запроса', payload?.code);
  }
  return payload;
}

export const get = (path) => api(path);
export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const patch = (path, body = {}) => api(path, { method: 'PATCH', body });
export const del = (path) => api(path, { method: 'DELETE' });

export async function refreshMe() {
  const data = await get('/api/me');
  state.user = data.user;
  state.counts = data.counts;
  window.dispatchEvent(new CustomEvent('lms:me', { detail: data }));
  return data;
}

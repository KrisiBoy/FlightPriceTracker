import {
  clearAuthToken,
  getApiBase,
  getAuthToken,
  setAuthToken,
} from './config.js';

export async function apiFetch(path, options = {}) {
  const { skipAuth = false, headers = {}, ...rest } = options;
  const requestHeaders = { 'Content-Type': 'application/json', ...headers };
  const token = getAuthToken();

  if (token && !skipAuth) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${getApiBase()}${path}`, {
    headers: requestHeaders,
    ...rest,
  });

  if (response.status === 401 && token) {
    clearAuthToken();
    throw new Error('Session expired. Please sign in again.');
  }

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = body.detail || JSON.stringify(body);
    } catch {
      // keep status text
    }
    throw new Error(detail);
  }

  if (response.status === 204) return null;
  return response.json();
}

export function logout() {
  clearAuthToken();
}

export { setAuthToken };

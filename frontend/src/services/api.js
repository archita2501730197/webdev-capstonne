const API_BASE = import.meta.env.VITE_API_URL || '';

export const getAccessToken = () =>
  localStorage.getItem('chatbuddy_access_token');

export const setAccessToken = (token) => {
  if (token) localStorage.setItem('chatbuddy_access_token', token);
};

export const clearSessionStorage = () => {
  localStorage.removeItem('chatbuddy_access_token');
  localStorage.removeItem('chatbuddy_user');
};

let refreshPromise = null;

const refreshAccessToken = async () => {
  if (refreshPromise) return refreshPromise;

  refreshPromise = fetch(`${API_BASE}/api/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.accessToken) {
        throw new Error(data.message || 'Session expired');
      }
      setAccessToken(data.accessToken);
      return data.accessToken;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

export const apiFetch = async (endpoint, options = {}) => {
  const token = getAccessToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  const skipRetry =
    options._retry ||
    endpoint.startsWith('/api/auth/login') ||
    endpoint.startsWith('/api/auth/register') ||
    endpoint.startsWith('/api/auth/refresh');

  if (response.status === 401 && !skipRetry) {
    try {
      const newToken = await refreshAccessToken();
      response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        _retry: true,
        credentials: 'include',
        headers: {
          ...headers,
          Authorization: `Bearer ${newToken}`,
        },
      });
    } catch {
      clearSessionStorage();
      window.location.href = '/login';
      throw new Error('Session expired. Please sign in again.');
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data;
};

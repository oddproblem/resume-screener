import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const api = axios.create({
  baseURL,
  withCredentials: true,
});

// Separate instance without the interceptor, used only to establish the session
const bootstrap = axios.create({ baseURL, withCredentials: true });

let sessionReady = null;

/**
 * Makes one request first so the server can issue the visitor session cookie.
 * Without this, the first parallel requests would each get a different visitor ID.
 * Resolves with the /auth/me response (or null if the server is unreachable).
 */
export function ensureSession() {
  if (!sessionReady) {
    sessionReady = bootstrap.get('/auth/me').catch(() => null);
  }
  return sessionReady;
}

api.interceptors.request.use(async (config) => {
  await ensureSession();
  return config;
});

export default api;

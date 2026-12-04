/**
 * REST API Service for Cloud Disaster Recovery Backend (Flask).
 * Communicates with /api/* endpoints (proxied by Vite in dev or via VITE_API_BASE_URL).
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  let response;

  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (networkErr) {
    throw new Error(
      'Unable to connect to the Flask backend API. Please verify the backend server is running on port 5001.'
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      (data && (data.error || data.message)) ||
      `Request failed with HTTP status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const drApi = {
  getStatus: () => request('/status'),
  getRecords: () => request('/records'),
  createRecord: (payload) =>
    request('/records', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createBackup: (simulateFailure = false) =>
    request('/backup', {
      method: 'POST',
      body: JSON.stringify({ simulate_failure: simulateFailure }),
    }),
  getBackups: () => request('/backups'),
  simulateFailure: () =>
    request('/failure', {
      method: 'POST',
    }),
  restoreFromBackup: () =>
    request('/restore', {
      method: 'POST',
    }),
  getAnalytics: () => request('/analytics'),
  resetSystem: () =>
    request('/reset', {
      method: 'POST',
    }),
};

import { Capacitor } from '@capacitor/core';

export const STORAGE_KEYS = {
  apiBase: 'flightTrackerApiBase',
  email: 'flightTrackerEmail',
  deviceToken: 'flightTrackerDeviceToken',
  authToken: 'flightTrackerAuthToken',
  guideDismissed: 'flightTrackerGuideDismissed',
};

export const MIN_PASSWORD_LENGTH = 8;

/** When true, API base URL is fixed (production / native builds). */
export const LOCK_API_BASE = import.meta.env.VITE_LOCK_API_BASE !== 'false';

export const CURRENCY_FORMAT = {
  USD: { symbol: '$', decimals: 2, position: 'before' },
  EUR: { symbol: '€', decimals: 2, position: 'before' },
  GBP: { symbol: '£', decimals: 2, position: 'before' },
  BGN: { symbol: 'лв', decimals: 2, position: 'after' },
  HUF: { symbol: 'Ft', decimals: 0, position: 'after' },
  JPY: { symbol: '¥', decimals: 0, position: 'before' },
};

export let supportedCurrencies = ['USD', 'EUR', 'GBP', 'BGN', 'HUF', 'JPY'];
export let stopsLabels = { any: 'Any', direct: 'Direct', connecting: 'Layover' };

export function setSupportedCurrencies(currencies) {
  supportedCurrencies = currencies;
}

export function setStopsLabels(labels) {
  stopsLabels = labels;
}

function defaultApiBase() {
  const envUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');

  if (Capacitor.isNativePlatform()) {
    return Capacitor.getPlatform() === 'android'
      ? 'http://10.0.2.2:8000/api'
      : 'http://localhost:8000/api';
  }

  if (window.location.protocol === 'file:' || !window.location.hostname) {
    return 'http://localhost:8000/api';
  }

  return `${window.location.origin}/api`;
}

export function getApiBase() {
  if (LOCK_API_BASE) return defaultApiBase();
  const stored = localStorage.getItem(STORAGE_KEYS.apiBase);
  return stored ? stored.replace(/\/$/, '') : defaultApiBase();
}

export function setApiBase(url) {
  localStorage.setItem(STORAGE_KEYS.apiBase, url.replace(/\/$/, ''));
}

export function getAuthToken() {
  return localStorage.getItem(STORAGE_KEYS.authToken);
}

export function setAuthToken(token) {
  localStorage.setItem(STORAGE_KEYS.authToken, token);
}

export function clearAuthToken() {
  localStorage.removeItem(STORAGE_KEYS.authToken);
}

export function formatPrice(amount, currency = 'USD') {
  if (amount == null || Number.isNaN(amount)) return '—';
  const code = String(currency).toUpperCase();
  const meta = CURRENCY_FORMAT[code];
  const zeroDecimals = meta?.decimals === 0;

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: zeroDecimals ? 0 : 2,
      maximumFractionDigits: zeroDecimals ? 0 : 2,
    }).format(amount);
  } catch {
    const fallback = meta || { symbol: code, position: 'after' };
    const formatted = zeroDecimals
      ? Math.round(amount).toLocaleString()
      : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return fallback.position === 'before'
      ? `${fallback.symbol}${formatted}`
      : `${formatted} ${fallback.symbol}`;
  }
}

export function formatDate(isoDate) {
  if (!isoDate) return '';
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

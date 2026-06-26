/**
 * Shared build environment helpers for Capacitor release scripts.
 */
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const frontendRoot = path.join(__dirname, '..');

export function productionBuildEnv() {
  const apiBase = process.env.VITE_API_BASE_URL
    || 'https://flightpricetracker-production.up.railway.app/api';

  return {
    ...process.env,
    VITE_API_BASE_URL: apiBase,
    VITE_LOCK_API_BASE: 'true',
    VITE_PUSH_NOTIFICATIONS_ENABLED: process.env.VITE_PUSH_NOTIFICATIONS_ENABLED || 'true',
  };
}

export function logBuildEnv(step) {
  console.log(step);
}

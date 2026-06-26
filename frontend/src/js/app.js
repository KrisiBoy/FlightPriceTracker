import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

import { apiFetch, logout, setAuthToken } from './api.js';
import {
  LOCK_API_BASE,
  MIN_PASSWORD_LENGTH,
  STORAGE_KEYS,
  formatDate,
  formatPrice,
  getAuthToken,
  setApiBase,
  setStopsLabels,
  setSupportedCurrencies,
  stopsLabels,
} from './config.js';

let authMode = 'login';
let currentUser = null;

function showGlobalError(message) {
  const el = document.getElementById('global-error');
  el.textContent = message;
  el.classList.toggle('hidden', !message);
}

function showRefreshStatus(message, isError = false) {
  const el = document.getElementById('refresh-status');
  el.textContent = message;
  el.classList.toggle('hidden', !message);
  el.classList.toggle('text-red-400', isError);
  el.classList.toggle('text-green-400', !isError && !!message);
  el.classList.toggle('text-slate-500', !message);
}

function showAuthScreen() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
  setAuthMode('login');
}

function showAppScreen() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
}

function setAuthTab(loginSelected) {
  const loginTab = document.getElementById('auth-tab-login');
  const registerTab = document.getElementById('auth-tab-register');
  loginTab.setAttribute('aria-selected', loginSelected ? 'true' : 'false');
  registerTab.setAttribute('aria-selected', loginSelected ? 'false' : 'true');
  loginTab.classList.toggle('text-white', loginSelected);
  loginTab.classList.toggle('bg-slate-800', loginSelected);
  loginTab.classList.toggle('text-slate-400', !loginSelected);
  registerTab.classList.toggle('text-white', !loginSelected);
  registerTab.classList.toggle('bg-slate-800', !loginSelected);
  registerTab.classList.toggle('text-slate-400', loginSelected);
}

function setAuthMode(mode) {
  authMode = mode;
  const isLogin = mode === 'login';
  setAuthTab(isLogin);

  document.getElementById('auth-subtitle').textContent = isLogin
    ? 'Sign in with the email and password for your account.'
    : 'Create your account to start tracking routes and price drops.';
  document.getElementById('auth-email-hint').textContent = isLogin
    ? 'Use the same email you registered with.'
    : 'We use this email for your account and optional price-drop alerts.';
  document.getElementById('auth-password-label').textContent = isLogin
    ? 'Your password'
    : 'Choose a password';
  document.getElementById('auth-password-hint').textContent = isLogin
    ? 'Enter the password you chose when you created this account.'
    : `Create a password with at least ${MIN_PASSWORD_LENGTH} characters. You will need it every time you sign in.`;

  const passwordInput = document.getElementById('auth-password');
  passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
  passwordInput.placeholder = isLogin
    ? 'Enter your account password'
    : `At least ${MIN_PASSWORD_LENGTH} characters`;
  passwordInput.type = 'password';
  document.getElementById('btn-auth-toggle-password').textContent = 'Show';
  document.getElementById('btn-auth-submit').textContent = isLogin ? 'Sign in' : 'Create account';
  document.getElementById('auth-switch-prefix').textContent = isLogin ? 'New here? ' : 'Already have an account? ';
  document.getElementById('auth-switch-action').textContent = isLogin ? 'Create an account' : 'Sign in';
  document.getElementById('auth-error').classList.add('hidden');
}

function validateAuthForm(email, password) {
  if (!email || !email.includes('@') || !email.includes('.')) {
    return 'Enter a valid email address.';
  }
  if (!password) {
    return authMode === 'login'
      ? 'Enter your account password.'
      : 'Choose a password for your new account.';
  }
  if (authMode === 'register' && password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

function updateGettingStarted(trackCount) {
  const guide = document.getElementById('getting-started');
  if (!guide) return;
  const dismissed = localStorage.getItem(STORAGE_KEYS.guideDismissed) === '1';
  guide.classList.toggle('hidden', dismissed || trackCount > 0);
}

function dismissGuide() {
  localStorage.setItem(STORAGE_KEYS.guideDismissed, '1');
  document.getElementById('getting-started')?.classList.add('hidden');
}

function applyUserProfile(user) {
  currentUser = user;
  const email = user.alert_email || user.email || '';
  if (email) localStorage.setItem(STORAGE_KEYS.email, email);
  const userEmail = document.getElementById('user-email');
  if (userEmail) userEmail.textContent = user.email;
}

function drawSparkline(canvas, history) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  if (!history || history.length < 2) {
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
    return;
  }

  const prices = history.map((row) => row.price);
  const min = Math.min(...prices);
  const range = Math.max(...prices) - min || 1;
  const padding = 4;
  const points = prices.map((price, index) => ({
    x: padding + (index / (prices.length - 1)) * (width - padding * 2),
    y: padding + (1 - (price - min) / range) * (height - padding * 2),
  }));

  const trendingDown = prices[prices.length - 1] < prices[0];
  ctx.strokeStyle = trendingDown ? '#4ade80' : '#94a3b8';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  const last = points[points.length - 1];
  ctx.fillStyle = trendingDown ? '#4ade80' : '#cbd5e1';
  ctx.beginPath();
  ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
  ctx.fill();
}

function stopsSummary(count) {
  if (count == null) return '';
  if (count === 0) return 'Direct';
  return `${count} stop${count === 1 ? '' : 's'}`;
}

function renderTrackCard(track) {
  const atLow = track.lowest_price != null
    && track.current_price != null
    && track.current_price <= track.lowest_price;
  const priceClass = atLow ? 'text-green-400' : 'text-white';

  const meta = [];
  if (track.provider_label) meta.push(track.provider_label);
  if (track.airline) meta.push(track.airline);
  const stops = stopsSummary(track.stops_count);
  if (stops) meta.push(stops);
  const metaHtml = meta.length
    ? `<p class="text-xs text-slate-500 mt-1">${meta.join(' · ')}</p>`
    : '';

  const stopsPref = track.stops && track.stops !== 'any'
    ? `<span class="text-slate-600"> · ${stopsLabels[track.stops] || track.stops}</span>`
    : '';

  return `
    <article class="bg-slate-850/60 border border-slate-800 rounded-2xl p-5 fade-in" data-id="${track.id}">
      <div class="flex justify-between items-start gap-3">
        <div>
          <p class="text-lg font-medium tracking-tight text-white">
            ${track.departure_city}
            <span class="text-slate-600 font-light mx-1">→</span>
            ${track.destination_city}
          </p>
          <p class="text-xs text-slate-500 mt-1 font-light">
            ${formatDate(track.departure_date)}${track.return_date ? ` – ${formatDate(track.return_date)}` : ''}${stopsPref}
          </p>
          ${metaHtml}
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <button type="button" data-edit="${track.id}" class="text-slate-600 hover:text-white text-xs transition" aria-label="Edit">Edit</button>
          <button type="button" data-delete="${track.id}" class="text-slate-600 hover:text-red-400 text-xs transition" aria-label="Delete">Remove</button>
        </div>
      </div>
      <div class="mt-5 flex items-end justify-between gap-4">
        <div>
          <p class="text-xs text-slate-500 uppercase tracking-wider">Current</p>
          <p class="text-2xl font-semibold ${priceClass} mt-0.5">${formatPrice(track.current_price, track.currency)}</p>
          ${track.lowest_price != null
            ? `<p class="text-xs text-slate-500 mt-1">Low ${formatPrice(track.lowest_price, track.currency)}</p>`
            : '<p class="text-xs text-slate-600 mt-1">Awaiting first check</p>'}
        </div>
        <canvas class="sparkline shrink-0" width="96" height="40" data-spark="${track.id}"></canvas>
      </div>
      <div class="mt-4 flex gap-2">
        <button type="button" data-book="${track.id}" class="flex-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl py-2.5 transition">
          Book flight
        </button>
      </div>
    </article>
  `;
}

async function loadTracks() {
  const list = document.getElementById('tracks-list');
  const empty = document.getElementById('tracks-empty');
  showGlobalError('');

  try {
    const tracks = await apiFetch('/tracks');
    list.innerHTML = '';

    if (!tracks.length) {
      empty.classList.remove('hidden');
      updateGettingStarted(0);
      return;
    }

    empty.classList.add('hidden');
    updateGettingStarted(tracks.length);

    for (const track of tracks) {
      let history = [];
      try {
        history = await apiFetch(`/tracks/${track.id}/history`);
      } catch {
        // sparkline optional
      }
      list.insertAdjacentHTML('beforeend', renderTrackCard(track));
      const canvas = list.querySelector(`[data-spark="${track.id}"]`);
      if (canvas) drawSparkline(canvas, history);
    }
  } catch (error) {
    showGlobalError(`Failed to load routes: ${error.message}`);
    empty.classList.remove('hidden');
  }
}

async function loadCurrencies() {
  const select = document.getElementById('currency');
  try {
    const data = await apiFetch('/currencies');
    setSupportedCurrencies(data.currencies);
    select.innerHTML = data.currencies
      .map((code) => `<option value="${code}"${code === data.default ? ' selected' : ''}>${code}</option>`)
      .join('');
  } catch {
    select.innerHTML = ['USD', 'EUR', 'GBP', 'BGN', 'HUF', 'JPY']
      .map((code) => `<option value="${code}"${code === 'USD' ? ' selected' : ''}>${code}</option>`)
      .join('');
  }
}

async function loadStops() {
  const select = document.getElementById('stops');
  try {
    const data = await apiFetch('/stops');
    setStopsLabels(data.labels || stopsLabels);
    select.innerHTML = data.options
      .map((value) => `<option value="${value}"${value === data.default ? ' selected' : ''}>${data.labels[value] || value}</option>`)
      .join('');
  } catch {
    select.innerHTML = Object.entries(stopsLabels)
      .map(([value, label]) => `<option value="${value}"${value === 'any' ? ' selected' : ''}>${label}</option>`)
      .join('');
  }
}

const airportControllers = [];

function hideSuggestions(input, list) {
  list.classList.add('hidden');
  list.innerHTML = '';
  input.setAttribute('aria-expanded', 'false');
}

function setupAirportAutocomplete(inputId, listId) {
  const input = document.getElementById(inputId);
  const list = document.getElementById(listId);
  let results = [];
  let selectedIndex = -1;
  let debounceTimer = null;
  let closeOthers = () => {};

  function selectAirport(airport) {
    input.value = airport.iata;
    hideSuggestions(input, list);
    selectedIndex = -1;
    results = [];
  }

  function renderSuggestions() {
    list.innerHTML = '';
    if (!results.length) {
      hideSuggestions(input, list);
      return;
    }

    results.forEach((airport, index) => {
      const item = document.createElement('li');
      item.setAttribute('role', 'option');
      item.className = 'airport-suggestion px-3 py-2.5 cursor-pointer hover:bg-slate-800 transition text-left';
      item.setAttribute('aria-selected', String(index === selectedIndex));
      item.innerHTML = `
        <span class="text-sm font-medium text-white tracking-wide">${airport.iata}</span>
        <span class="text-xs text-slate-400 block truncate">${airport.city} · ${airport.country}</span>
      `;
      item.addEventListener('mousedown', (event) => {
        event.preventDefault();
        selectAirport(airport);
      });
      list.appendChild(item);
    });

    list.classList.remove('hidden');
    input.setAttribute('aria-expanded', 'true');
  }

  async function search(query) {
    const trimmed = query.trim();
    if (trimmed.length < 1) {
      results = [];
      hideSuggestions(input, list);
      return;
    }

    try {
      results = await apiFetch(`/airports/search?q=${encodeURIComponent(trimmed)}&limit=8`);
      selectedIndex = results.length ? 0 : -1;
      renderSuggestions();
    } catch {
      hideSuggestions(input, list);
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => search(input.value), 200);
  });

  input.addEventListener('focus', () => {
    closeOthers();
    if (input.value.trim()) search(input.value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault();
      selectedIndex = Math.min(selectedIndex + 1, results.length - 1);
      renderSuggestions();
      return;
    }
    if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault();
      selectedIndex = Math.max(selectedIndex - 1, 0);
      renderSuggestions();
      return;
    }
    if (event.key === 'Enter' && selectedIndex >= 0 && results[selectedIndex]) {
      event.preventDefault();
      selectAirport(results[selectedIndex]);
      return;
    }
    if (event.key === 'Escape') hideSuggestions(input, list);
  });

  input.addEventListener('blur', () => {
    setTimeout(() => hideSuggestions(input, list), 150);
  });

  return {
    hide: () => hideSuggestions(input, list),
    setCloseOtherHandler(handler) {
      closeOthers = handler;
    },
  };
}

function hideAllAirportSuggestions() {
  airportControllers.forEach((controller) => controller.hide());
}

function resetTrackForm() {
  document.getElementById('form-add').reset();
  document.getElementById('track-id').value = '';
  document.getElementById('modal-title').textContent = 'Track a route';
  document.getElementById('form-submit').textContent = 'Start tracking';
  document.getElementById('departure-date').min = new Date().toISOString().slice(0, 10);
  hideAllAirportSuggestions();
}

function openTrackModal() {
  resetTrackForm();
  document.getElementById('form-error').classList.add('hidden');
  document.getElementById('modal').classList.remove('hidden');
}

function closeTrackModal() {
  document.getElementById('modal').classList.add('hidden');
  resetTrackForm();
}

async function openEditTrack(trackId) {
  resetTrackForm();
  document.getElementById('form-error').classList.add('hidden');

  try {
    const track = await apiFetch(`/tracks/${trackId}`);
    document.getElementById('track-id').value = String(track.id);
    document.getElementById('departure').value = track.departure_city;
    document.getElementById('destination').value = track.destination_city;
    document.getElementById('departure-date').value = track.departure_date;
    document.getElementById('return-date').value = track.return_date || '';
    document.getElementById('target-price').value = track.target_price ?? '';
    document.getElementById('currency').value = track.currency;
    document.getElementById('stops').value = track.stops || 'any';
    document.getElementById('modal-title').textContent = 'Edit route';
    document.getElementById('form-submit').textContent = 'Save changes';
    document.getElementById('modal').classList.remove('hidden');
  } catch (error) {
    showGlobalError(error.message);
  }
}

function openSettingsModal() {
  const apiWrap = document.getElementById('settings-api-wrap');
  if (apiWrap) apiWrap.classList.toggle('hidden', LOCK_API_BASE);

  document.getElementById('settings-api').value = getApiBase();
  document.getElementById('settings-email').value =
    currentUser?.alert_email
    || localStorage.getItem(STORAGE_KEYS.email)
    || currentUser?.email
    || '';
  document.getElementById('settings-email-notifications').checked =
    currentUser?.email_notifications_enabled ?? true;
  document.getElementById('settings-push-notifications').checked =
    currentUser?.push_notifications_enabled ?? true;

  const pushHint = document.getElementById('settings-push-hint');
  const pushToggle = document.getElementById('settings-push-notifications');
  if (pushHint && pushToggle) {
    pushHint.textContent = Capacitor.isNativePlatform()
      ? 'Instant alerts on Android'
      : 'Requires the Android app';
  }

  document.getElementById('settings-status').classList.add('hidden');
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
}

function shouldUsePush() {
  return Capacitor.isNativePlatform()
    && getAuthToken()
    && (currentUser?.push_notifications_enabled ?? true);
}

function getDeviceToken() {
  return localStorage.getItem(STORAGE_KEYS.deviceToken);
}

function setDeviceToken(token) {
  if (token) localStorage.setItem(STORAGE_KEYS.deviceToken, token);
}

async function registerDeviceToken() {
  const token = getDeviceToken();
  if (!token || !getAuthToken()) return null;
  return apiFetch('/devices/register', {
    method: 'POST',
    body: JSON.stringify({
      fcm_token: token,
      email: localStorage.getItem(STORAGE_KEYS.email) || null,
    }),
  });
}

async function setupPushNotifications() {
  if (!shouldUsePush()) return;

  try {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive === 'prompt') {
      permission = await PushNotifications.requestPermissions();
    }
    if (permission.receive !== 'granted') return;

    await PushNotifications.removeAllListeners();
    PushNotifications.addListener('registration', async (event) => {
      setDeviceToken(event.value);
      try {
        await apiFetch('/devices/register', {
          method: 'POST',
          body: JSON.stringify({
            fcm_token: event.value,
            email: localStorage.getItem(STORAGE_KEYS.email) || null,
          }),
        });
      } catch (error) {
        console.warn('Device registration failed:', error.message);
      }
    });
    PushNotifications.addListener('registrationError', (error) => {
      console.warn('Push registration error:', error);
    });
    await PushNotifications.register();
  } catch (error) {
    console.warn('Push notifications unavailable:', error.message);
  }
}

async function refreshTracks() {
  const button = document.getElementById('btn-refresh');
  button.disabled = true;
  button.textContent = 'Checking…';
  showGlobalError('');
  showRefreshStatus('');

  try {
    const result = await apiFetch('/refresh', { method: 'POST' });
    await loadTracks();

    if (result.errors > 0 && result.routes_checked === 0) {
      showRefreshStatus('No active routes to check.', true);
    } else if (result.errors > 0) {
      showRefreshStatus(`Checked ${result.routes_checked} route(s). ${result.errors} failed.`, true);
    } else if (result.drops_detected > 0) {
      showRefreshStatus(`Checked ${result.routes_checked} route(s). ${result.drops_detected} price drop(s) detected!`);
    } else if (result.routes_checked === 0) {
      showRefreshStatus('No active routes to check.');
    } else {
      showRefreshStatus(`Checked ${result.routes_checked} route(s). No drops.`);
    }
  } catch (error) {
    showGlobalError(error.message);
    showRefreshStatus('Refresh failed.', true);
  } finally {
    button.disabled = false;
    button.textContent = 'Refresh now';
  }
}

export async function openFlightBooking(trackId) {
  const button = document.querySelector(`[data-book="${trackId}"]`);
  if (button) {
    button.disabled = true;
    button.textContent = 'Opening…';
  }

  try {
    const { url } = await apiFetch(`/tracks/${trackId}/booking`);
    if (!url) throw new Error('No booking URL returned');

    if (Capacitor.isNativePlatform()) {
      await Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  } catch (error) {
    showGlobalError(error.message || 'Could not open booking link');
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'Book flight';
    }
  }
}

async function saveSettings() {
  const email = document.getElementById('settings-email').value.trim();
  const apiUrl = document.getElementById('settings-api').value.trim();
  const emailEnabled = document.getElementById('settings-email-notifications').checked;
  const pushEnabled = document.getElementById('settings-push-notifications').checked;
  const status = document.getElementById('settings-status');

  if (apiUrl) setApiBase(apiUrl);

  try {
    const user = await apiFetch('/auth/notifications', {
      method: 'PUT',
      body: JSON.stringify({
        email_notifications_enabled: emailEnabled,
        push_notifications_enabled: pushEnabled,
        alert_email: email || null,
      }),
    });
    applyUserProfile(user);
    if (email) localStorage.setItem(STORAGE_KEYS.email, email);

    if (shouldUsePush()) {
      await registerDeviceToken();
      await setupPushNotifications();
    }

    status.textContent = 'Settings saved';
    status.classList.remove('hidden', 'text-red-400');
    status.classList.add('text-green-400');
    setTimeout(closeSettingsModal, 800);
  } catch (error) {
    status.textContent = error.message;
    status.classList.remove('hidden', 'text-green-400');
    status.classList.add('text-red-400');
  }
}

async function submitAuth() {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const errorEl = document.getElementById('auth-error');
  errorEl.classList.add('hidden');

  const validationError = validateAuthForm(email, password);
  if (validationError) {
    errorEl.textContent = validationError;
    errorEl.classList.remove('hidden');
    return;
  }

  try {
    const path = authMode === 'register' ? '/auth/register' : '/auth/login';
    const { access_token: token } = await apiFetch(path, {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    });

    setAuthToken(token);
    if (email) localStorage.setItem(STORAGE_KEYS.email, email);
    showAppScreen();
    await bootstrapApp();
  } catch (error) {
    errorEl.textContent = error.message;
    errorEl.classList.remove('hidden');
  }
}

function handleLogout() {
  logout();
  showAuthScreen();
}

async function bootstrapApp() {
  await Promise.all([loadCurrencies(), loadStops()]);
  const user = await apiFetch('/auth/me');
  applyUserProfile(user);
  await setupPushNotifications();
  await loadTracks();
}

function bindEvents() {
  const departure = setupAirportAutocomplete('departure', 'departure-suggestions');
  const destination = setupAirportAutocomplete('destination', 'destination-suggestions');
  departure.setCloseOtherHandler(() => destination.hide());
  destination.setCloseOtherHandler(() => departure.hide());
  airportControllers.push(departure, destination);

  document.getElementById('auth-tab-login').addEventListener('click', () => setAuthMode('login'));
  document.getElementById('auth-tab-register').addEventListener('click', () => setAuthMode('register'));
  document.getElementById('btn-auth-switch').addEventListener('click', () => {
    setAuthMode(authMode === 'login' ? 'register' : 'login');
  });
  document.getElementById('btn-auth-submit').addEventListener('click', submitAuth);
  document.getElementById('btn-auth-toggle-password').addEventListener('click', () => {
    const input = document.getElementById('auth-password');
    const toggle = document.getElementById('btn-auth-toggle-password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
  });
  document.getElementById('btn-dismiss-guide').addEventListener('click', dismissGuide);
  document.getElementById('auth-form').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitAuth();
    }
  });

  document.getElementById('btn-logout').addEventListener('click', handleLogout);
  document.getElementById('btn-add').addEventListener('click', openTrackModal);
  document.getElementById('btn-refresh').addEventListener('click', refreshTracks);
  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
  document.getElementById('modal-close').addEventListener('click', closeTrackModal);
  document.getElementById('settings-modal-close').addEventListener('click', closeSettingsModal);
  document.getElementById('modal').addEventListener('click', (event) => {
    if (event.target.id === 'modal') closeTrackModal();
  });
  document.getElementById('settings-modal').addEventListener('click', (event) => {
    if (event.target.id === 'settings-modal') closeSettingsModal();
  });
  document.getElementById('btn-save-settings').addEventListener('click', saveSettings);

  document.getElementById('form-add').addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorEl = document.getElementById('form-error');
    errorEl.classList.add('hidden');

    const payload = {
      departure_city: document.getElementById('departure').value.trim(),
      destination_city: document.getElementById('destination').value.trim(),
      departure_date: document.getElementById('departure-date').value,
      return_date: document.getElementById('return-date').value || null,
      target_price: document.getElementById('target-price').value
        ? Number(document.getElementById('target-price').value)
        : null,
      currency: document.getElementById('currency').value,
      stops: document.getElementById('stops').value,
    };

    const trackId = document.getElementById('track-id').value;
    const method = trackId ? 'PUT' : 'POST';
    const path = trackId ? `/tracks/${trackId}` : '/tracks';

    try {
      await apiFetch(path, { method, body: JSON.stringify(payload) });
      closeTrackModal();
      await loadTracks();
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
  });

  document.getElementById('tracks-list').addEventListener('click', async (event) => {
    const editId = event.target.closest('[data-edit]')?.dataset.edit;
    const deleteId = event.target.closest('[data-delete]')?.dataset.delete;
    const bookId = event.target.closest('[data-book]')?.dataset.book;

    if (editId) {
      await openEditTrack(Number(editId));
      return;
    }

    if (deleteId) {
      if (!confirm('Stop tracking this route?')) return;
      try {
        await apiFetch(`/tracks/${deleteId}`, { method: 'DELETE' });
        await loadTracks();
      } catch (error) {
        showGlobalError(error.message);
      }
      return;
    }

    if (bookId) {
      await openFlightBooking(Number(bookId));
    }
  });
}

export async function initApp() {
  bindEvents();

  if (LOCK_API_BASE) {
    document.getElementById('settings-api-wrap')?.classList.add('hidden');
  }

  if (!getAuthToken()) {
    showAuthScreen();
    return;
  }

  showAppScreen();
  try {
    await bootstrapApp();
  } catch (error) {
    logout();
    showAuthScreen();
    const errorEl = document.getElementById('auth-error');
    errorEl.textContent = error.message;
    errorEl.classList.remove('hidden');
  }
}

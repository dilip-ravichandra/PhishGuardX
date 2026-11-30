/**
 * PhishGuardX background service worker.
 *
 * - Owns authentication: the access token lives in chrome.storage.session
 *   (cleared when the browser closes), the user profile in storage.local.
 *   Passwords are never stored - only sent once to /auth/login.
 * - Performs every API call, so content scripts never see the token.
 *   Extension service workers with host_permissions are not subject to CORS.
 * - Provides right-click menus and the toolbar badge.
 */

const DEFAULTS = {
  apiBase: 'http://localhost:4000/api/v1',
  appBase: 'http://localhost:5173'
};

async function getConfig() {
  const stored = await chrome.storage.local.get(['apiBase', 'appBase']);
  return { apiBase: stored.apiBase || DEFAULTS.apiBase, appBase: stored.appBase || DEFAULTS.appBase };
}

async function getToken() {
  const { accessToken } = await chrome.storage.session.get('accessToken');
  return accessToken || null;
}

async function setSession(accessToken, user) {
  await chrome.storage.session.set({ accessToken });
  if (user) await chrome.storage.local.set({ user });
}

async function clearSession() {
  await chrome.storage.session.remove('accessToken');
  await chrome.storage.local.remove(['user', 'preferences']);
  await chrome.action.setBadgeText({ text: '' });
}

class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function rawFetch(path, { method = 'GET', body, token, isForm = false } = {}) {
  const { apiBase } = await getConfig();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(apiBase + path, {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
      credentials: 'include'
    });
  } catch {
    throw new ApiError('Cannot reach the PhishGuardX server. Is the backend running on ' + apiBase + '?', 0, 'NETWORK');
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok || json.success === false) {
    throw new ApiError(json?.error?.message || `Request failed (${response.status})`, response.status, json?.error?.code);
  }
  return json.data;
}

/** Authenticated call with one silent refresh attempt on 401. */
async function api(path, options = {}) {
  let token = await getToken();
  if (!token) token = await tryRefresh();
  if (!token) throw new ApiError('Please sign in to PhishGuardX from the extension popup.', 401, 'SIGNED_OUT');
  try {
    return await rawFetch(path, { ...options, token });
  } catch (error) {
    if (error.status !== 401) throw error;
    const refreshed = await tryRefresh();
    if (!refreshed) {
      await clearSession();
      throw new ApiError('Your session expired. Please sign in again from the extension popup.', 401, 'SIGNED_OUT');
    }
    return rawFetch(path, { ...options, token: refreshed });
  }
}

async function tryRefresh() {
  try {
    const data = await rawFetch('/auth/refresh', { method: 'POST' });
    await setSession(data.accessToken, data.user);
    return data.accessToken;
  } catch {
    return null;
  }
}

async function loadPreferences() {
  try {
    const settings = await api('/settings');
    await chrome.storage.local.set({ preferences: settings.preferences });
    return settings.preferences;
  } catch {
    return null;
  }
}

function setBadge(verdict) {
  const map = {
    phishing: { text: '!', color: '#dc2626' },
    suspicious: { text: '?', color: '#d97706' },
    legitimate: { text: '✓', color: '#16a34a' }
  };
  const badge = map[verdict];
  if (!badge) return;
  chrome.action.setBadgeText({ text: badge.text });
  chrome.action.setBadgeBackgroundColor({ color: badge.color });
}

function emailToText({ subject = '', sender = '', body = '' }) {
  return `Subject: ${subject}\nFrom: ${sender}\n\n${body}`.slice(0, 95000);
}

async function scanEmail(payload) {
  const text = emailToText(payload);
  if (text.replace(/\s/g, '').length < 10) throw new ApiError('Could not read enough of this email to scan it.', 400);
  const result = await api('/scans/email/text', { method: 'POST', body: { text } });
  setBadge(result.prediction);
  await chrome.storage.local.set({ lastScan: { ...result, scannedAt: Date.now() } });
  return result;
}

async function handleMessage(message) {
  switch (message?.type) {
    case 'login': {
      const data = await rawFetch('/auth/login', { method: 'POST', body: { email: message.email, password: message.password } });
      await setSession(data.accessToken, data.user);
      await loadPreferences();
      return { user: data.user };
    }
    case 'logout': {
      const token = await getToken();
      if (token) await rawFetch('/auth/logout', { method: 'POST', token }).catch(() => undefined);
      await clearSession();
      return { ok: true };
    }
    case 'session': {
      const { user } = await chrome.storage.local.get('user');
      let token = await getToken();
      if (!token && user) token = await tryRefresh();
      return { signedIn: !!token, user: token ? user : null, config: await getConfig() };
    }
    case 'scanEmail':
      return scanEmail(message.payload);
    case 'lookup':
      return api('/threat-intel/lookup', { method: 'POST', body: { indicator: message.indicator } });
    case 'stats':
      return api('/scans/stats');
    case 'recent':
      return api('/scans/history?page=1&limit=5');
    case 'preferences': {
      const { preferences } = await chrome.storage.local.get('preferences');
      return preferences || (await loadPreferences());
    }
    case 'setAutoScan': {
      const settings = await api('/settings/preferences', { method: 'PATCH', body: { extensionAutoScan: !!message.value } });
      await chrome.storage.local.set({ preferences: settings.preferences });
      return settings.preferences;
    }
    case 'setConfig': {
      await chrome.storage.local.set({ apiBase: message.apiBase || DEFAULTS.apiBase, appBase: message.appBase || DEFAULTS.appBase });
      await clearSession();
      return getConfig();
    }
    case 'openApp': {
      const { appBase } = await getConfig();
      await chrome.tabs.create({ url: appBase + (message.path || '/dashboard') });
      return { ok: true };
    }
    default:
      throw new ApiError('Unknown request', 400);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error) => sendResponse({ ok: false, error: error.message || String(error), code: error.code }));
  return true; // keep the channel open for the async response
});

/* ------------------------------ Context menus ------------------------------ */

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'pgx-link', title: 'Check this link with PhishGuardX', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'pgx-selection', title: 'Scan selected text with PhishGuardX', contexts: ['selection'] });
  });
});

function notify(title, message) {
  chrome.notifications.create({ type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title, message, priority: 2 });
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  try {
    if (info.menuItemId === 'pgx-link' && info.linkUrl) {
      const r = await handleMessage({ type: 'lookup', indicator: info.linkUrl });
      const reasons = r.checks.filter((c) => c.weight > 0).slice(0, 3).map((c) => c.label).join(', ');
      notify(`Link is ${r.verdict.toUpperCase()} (threat score ${r.score})`, `${r.host}${reasons ? ' - ' + reasons : ' - no warning signs found'}`);
    }
    if (info.menuItemId === 'pgx-selection' && info.selectionText) {
      const r = await scanEmail({ subject: '', sender: '', body: info.selectionText });
      const top = r.riskIndicators.slice(0, 2).map((i) => i.label).join(', ');
      notify(`${r.prediction.toUpperCase()} - risk ${r.riskScore}/100`, top || 'No phishing indicators found. Saved to your scan history.');
    }
  } catch (error) {
    notify('PhishGuardX', error.message || 'Something went wrong');
  }
});

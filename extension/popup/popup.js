const $ = (id) => document.getElementById(id);

function send(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => resolve(response || { ok: false, error: 'No response from extension' }));
  });
}

function show(view) {
  for (const v of ['loading', 'login', 'main']) $(`view-${v}`).classList.toggle('hidden', v !== view);
  $('status-dot').classList.toggle('on', view === 'main');
  $('status-dot').title = view === 'main' ? 'Signed in' : 'Signed out';
}

function li(text, verdict) {
  const item = document.createElement('li');
  const s = document.createElement('span');
  s.className = 's';
  s.textContent = text;
  const pill = document.createElement('span');
  pill.className = `pill ${verdict}`;
  pill.textContent = verdict === 'legitimate' ? 'safe' : verdict;
  item.append(s, pill);
  return item;
}

async function loadMain(user) {
  $('user-name').textContent = user?.name ? `${user.name}` : 'PhishGuardX user';
  show('main');
  const [stats, recent, prefs] = await Promise.all([send({ type: 'stats' }), send({ type: 'recent' }), send({ type: 'preferences' })]);
  if (stats.ok) {
    $('st-total').textContent = stats.data.total;
    $('st-phishing').textContent = stats.data.phishing;
    $('st-suspicious').textContent = stats.data.suspicious;
    $('st-legit').textContent = stats.data.legitimate;
  } else if (stats.code === 'SIGNED_OUT') {
    return show('login');
  }
  const list = $('recent');
  list.replaceChildren();
  if (recent.ok && recent.data.scans.length) {
    for (const scan of recent.data.scans) list.append(li(scan.emailMetadata.subject || scan.emailMetadata.sender || '(no subject)', scan.prediction));
  } else {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'No scans yet - open an email in Gmail or Outlook.';
    list.append(empty);
  }
  if (prefs.ok && prefs.data) $('autoscan').checked = !!prefs.data.extensionAutoScan;
}

async function init() {
  const session = await send({ type: 'session' });
  if (session.ok) {
    $('cfg-api').value = session.data.config.apiBase;
    $('cfg-app').value = session.data.config.appBase;
  }
  if (session.ok && session.data.signedIn) await loadMain(session.data.user);
  else show('login');
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('login-btn');
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  $('login-error').classList.add('hidden');
  const res = await send({ type: 'login', email: $('login-email').value.trim(), password: $('login-password').value });
  btn.disabled = false;
  btn.textContent = 'Sign in';
  $('login-password').value = '';
  if (res.ok) await loadMain(res.data.user);
  else {
    $('login-error').textContent = res.error;
    $('login-error').classList.remove('hidden');
  }
});

$('logout-btn').addEventListener('click', async () => {
  await send({ type: 'logout' });
  show('login');
});

$('check-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const value = $('check-input').value.trim();
  if (!value) return;
  const box = $('check-result');
  const btn = $('check-btn');
  btn.disabled = true;
  box.classList.remove('hidden');
  box.textContent = 'Checking DNS, domain age and reputation...';
  const res = await send({ type: 'lookup', indicator: value });
  btn.disabled = false;
  box.replaceChildren();
  if (!res.ok) {
    box.textContent = res.error;
    return;
  }
  const r = res.data;
  const head = document.createElement('div');
  const v = document.createElement('span');
  v.className = `v pill ${r.verdict}`;
  v.textContent = r.verdict;
  head.append(v, ` ${r.host} · threat score ${r.score}`);
  const ul = document.createElement('ul');
  const reasons = r.checks.filter((c) => c.weight > 0).slice(0, 4);
  for (const c of reasons.length ? reasons : r.checks.filter((c) => c.status === 'pass').slice(0, 2)) {
    const item = document.createElement('li');
    item.textContent = `${c.label}: ${c.detail}`;
    ul.append(item);
  }
  box.append(head, ul);
});

$('autoscan').addEventListener('change', async (e) => {
  const res = await send({ type: 'setAutoScan', value: e.target.checked });
  if (!res.ok) e.target.checked = !e.target.checked;
});

$('open-dashboard').addEventListener('click', () => send({ type: 'openApp', path: '/dashboard' }));
$('open-register').addEventListener('click', (e) => {
  e.preventDefault();
  send({ type: 'openApp', path: '/register' });
});

$('cfg-save').addEventListener('click', async () => {
  const apiBase = $('cfg-api').value.trim();
  const appBase = $('cfg-app').value.trim();
  const errorBox = $('login-error');
  errorBox.classList.add('hidden');
  let origin;
  try {
    origin = new URL(apiBase).origin;
  } catch {
    errorBox.textContent = 'Enter a valid API URL, e.g. https://your-app.vercel.app/api/v1';
    errorBox.classList.remove('hidden');
    return;
  }
  // A deployed server (e.g. https://your-app.vercel.app) needs host access granted at runtime.
  // permissions.request must run inside this click, before any other await.
  if (!origin.startsWith('http://localhost') && !origin.startsWith('http://127.0.0.1')) {
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) {
      errorBox.textContent = `PhishGuardX needs permission to reach ${origin} to scan emails.`;
      errorBox.classList.remove('hidden');
      return;
    }
  }
  await send({ type: 'setConfig', apiBase, appBase: appBase || origin });
  $('cfg-save').textContent = 'Saved';
  setTimeout(() => ($('cfg-save').textContent = 'Save'), 1200);
});

init();

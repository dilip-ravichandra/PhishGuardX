/**
 * PhishGuardX content script for Gmail and Outlook on the web.
 * Detects an opened email, injects a "Scan with PhishGuardX" button,
 * extracts subject / sender / body and shows the verdict in an overlay.
 * All UI is rendered inside Shadow DOM so the mail client's CSS can't
 * affect it (and ours can't affect the mail client).
 */
(() => {
  if (window.__phishguardx) return;
  window.__phishguardx = true;

  const HOST = location.hostname;
  const IS_GMAIL = HOST === 'mail.google.com';
  const autoScanned = new Set();
  let preferences = null;

  /* ------------------------------ helpers ------------------------------ */

  function send(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: 'Extension was reloaded - refresh this page.' });
          else resolve(response || { ok: false, error: 'No response' });
        });
      } catch {
        resolve({ ok: false, error: 'Extension was reloaded - refresh this page.' });
      }
    });
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const child of [].concat(children)) if (child) node.append(child);
    return node;
  }

  const cleanText = (s) => (s || '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  /* --------------------------- email extraction --------------------------- */

  function extractGmail() {
    const subjectEl = document.querySelector('h2.hP');
    if (!subjectEl) return null;
    const messages = [...document.querySelectorAll('div.adn')].filter((m) => m.querySelector('.a3s'));
    const msg = messages[messages.length - 1];
    if (!msg) return null;
    const senderEl = msg.querySelector('span.gD');
    const name = senderEl?.getAttribute('name') || senderEl?.textContent || '';
    const address = senderEl?.getAttribute('email') || '';
    const bodyEl = msg.querySelector('.a3s');
    const links = [...bodyEl.querySelectorAll('a[href^="http"]')].map((a) => a.href).slice(0, 25);
    return {
      anchor: subjectEl,
      subject: cleanText(subjectEl.textContent),
      sender: address ? `${name} <${address}>` : name,
      body: cleanText(bodyEl.innerText) + (links.length ? '\n\nLinks:\n' + links.join('\n') : '')
    };
  }

  function extractOutlook() {
    const pane =
      document.querySelector('[aria-label="Reading Pane"]') ||
      document.querySelector('#ReadingPaneContainerId') ||
      document.querySelector('div[role="main"]');
    if (!pane) return null;
    const bodyEl = pane.querySelector('[aria-label="Message body"]') || pane.querySelector('div[role="document"]');
    if (!bodyEl) return null;
    const subjectEl = pane.querySelector('[role="heading"]');
    const fromEl = pane.querySelector('[aria-label^="From"]') || pane.querySelector('span[title*="@"]');
    const fromText = fromEl?.getAttribute('title') || fromEl?.getAttribute('aria-label') || fromEl?.textContent || '';
    const address = (fromText.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || [''])[0];
    const name = cleanText((fromEl?.textContent || '').replace(/<.*?>/, ''));
    const links = [...bodyEl.querySelectorAll('a[href^="http"]')].map((a) => a.href).slice(0, 25);
    return {
      anchor: subjectEl || bodyEl,
      subject: cleanText(subjectEl?.textContent || ''),
      sender: address ? `${name || address} <${address}>` : name,
      body: cleanText(bodyEl.innerText) + (links.length ? '\n\nLinks:\n' + links.join('\n') : '')
    };
  }

  const extract = () => (IS_GMAIL ? extractGmail() : extractOutlook());

  /* ------------------------------- styles ------------------------------- */

  const STYLE = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: Inter, 'Segoe UI', system-ui, sans-serif; }
    .btn { display:inline-flex; align-items:center; gap:6px; margin:6px 0 6px 10px; padding:6px 12px; border:0; border-radius:999px;
      background:linear-gradient(90deg,#16a34a,#22c55e); color:#fff; font-size:12px; font-weight:600; cursor:pointer;
      box-shadow:0 2px 8px rgba(22,163,74,.35); transition:transform .15s, box-shadow .15s; }
    .btn:hover { transform:translateY(-1px); box-shadow:0 4px 14px rgba(22,163,74,.45); }
    .btn:disabled { opacity:.7; cursor:wait; }
    .spin { width:12px; height:12px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .8s linear infinite; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .panel { position:fixed; right:20px; bottom:20px; width:340px; max-height:70vh; overflow:auto; z-index:2147483647;
      background:#0f1411; color:#e2e8f0; border:1px solid #1f2622; border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,.5);
      animation:pop .35s cubic-bezier(.2,.9,.3,1.2); }
    @keyframes pop { from { opacity:0; transform:translateY(16px) scale(.97); } to { opacity:1; transform:none; } }
    .head { display:flex; align-items:center; justify-content:space-between; padding:12px 14px; border-bottom:1px solid #1f2622; }
    .brand { display:flex; align-items:center; gap:8px; font-weight:700; font-size:12px; letter-spacing:.08em; color:#22c55e; }
    .x { background:none; border:0; color:#64748b; font-size:18px; cursor:pointer; line-height:1; }
    .x:hover { color:#e2e8f0; }
    .body { padding:14px; }
    .verdict { display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .badge { padding:4px 10px; border-radius:999px; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; }
    .phishing { background:rgba(239,68,68,.15); color:#f87171; border:1px solid rgba(239,68,68,.35); }
    .suspicious { background:rgba(245,158,11,.15); color:#fbbf24; border:1px solid rgba(245,158,11,.35); }
    .legitimate { background:rgba(34,197,94,.15); color:#4ade80; border:1px solid rgba(34,197,94,.35); }
    .score { font-size:26px; font-weight:800; }
    .score small { font-size:12px; color:#64748b; font-weight:500; }
    .bar { height:6px; background:#1f2622; border-radius:999px; overflow:hidden; margin:10px 0 4px; }
    .fill { height:100%; border-radius:999px; width:0; transition:width .9s cubic-bezier(.2,.8,.2,1); }
    .muted { color:#64748b; font-size:11px; }
    .advice { margin:10px 0; font-size:12px; line-height:1.5; color:#cbd5e1; }
    ul { list-style:none; margin:8px 0 0; padding:0; display:flex; flex-direction:column; gap:6px; }
    li { padding:8px 10px; border-radius:10px; background:#151b17; border:1px solid #1f2622; font-size:12px; }
    li b { display:block; color:#e2e8f0; margin-bottom:2px; }
    li span { color:#94a3b8; }
    .sev-high { border-left:3px solid #ef4444; } .sev-medium { border-left:3px solid #f59e0b; } .sev-low { border-left:3px solid #64748b; }
    .actions { display:flex; gap:8px; margin-top:12px; }
    .a { flex:1; padding:8px; border-radius:10px; border:1px solid #1f2622; background:#151b17; color:#e2e8f0; font-size:12px; cursor:pointer; }
    .a.primary { background:linear-gradient(90deg,#16a34a,#22c55e); border:0; font-weight:600; }
    .a:hover { filter:brightness(1.1); }
    .err { color:#f87171; font-size:12px; line-height:1.5; }
  `;

  // Security: SHIELD_SVG and the spinner markup are the ONLY strings ever assigned
  // via innerHTML - static constants. Everything derived from emails or the API
  // is inserted with textContent (see el()), so page content can't inject markup.
  const SHIELD_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';

  /* ------------------------------ result panel ------------------------------ */

  let panelHost = null;

  function closePanel() {
    panelHost?.remove();
    panelHost = null;
  }

  function showPanel(render) {
    closePanel();
    panelHost = el('div', { id: 'phishguardx-panel-host' });
    const root = panelHost.attachShadow({ mode: 'open' });
    root.append(el('style', { text: STYLE }));
    const brand = el('div', { class: 'brand' });
    brand.innerHTML = SHIELD_SVG; // static, trusted markup
    brand.append(' PHISHGUARD X');
    const body = el('div', { class: 'body' });
    root.append(el('div', { class: 'panel' }, [el('div', { class: 'head' }, [brand, el('button', { class: 'x', text: '×', title: 'Close', onclick: closePanel })]), body]));
    document.body.append(panelHost);
    render(body);
  }

  function renderResult(body, result, email) {
    const colors = { phishing: '#ef4444', suspicious: '#f59e0b', legitimate: '#22c55e' };
    const label = { phishing: 'Phishing', suspicious: 'Suspicious', legitimate: 'Looks safe' }[result.prediction] || result.prediction;
    const advice = {
      phishing: 'Do not click links, open attachments or reply. Report this email and delete it.',
      suspicious: 'Be careful. Verify the sender through another channel before acting on this email.',
      legitimate: 'No significant phishing indicators found. Stay alert for unexpected requests.'
    }[result.prediction];
    const fill = el('div', { class: 'fill', style: `background:${colors[result.prediction]}` });
    const showSignals = preferences?.showAiSignals !== false;
    const indicators = result.riskIndicators.filter((i) => showSignals || !i.label.startsWith('AI signal')).slice(0, 5);
    const badLinks = (result.technicalAnalysis?.links || []).filter((l) => l.verdict !== 'clean').length;

    body.append(
      el('div', { class: 'verdict' }, [
        el('span', { class: `badge ${result.prediction}`, text: label }),
        el('div', { class: 'score' }, [String(result.riskScore), el('small', { text: ' / 100 risk' })])
      ]),
      el('div', { class: 'bar' }, fill),
      el('div', { class: 'muted', text: `Confidence ${Math.round(result.confidence * 100)}% · ${result.modelVersion}${badLinks ? ` · ${badLinks} risky link(s)` : ''}` }),
      el('p', { class: 'advice', text: advice }),
      indicators.length
        ? el('ul', {}, indicators.map((i) => el('li', { class: `sev-${i.severity}` }, [el('b', { text: i.label }), el('span', { text: i.explanation })])))
        : null,
      el('div', { class: 'actions' }, [
        el('button', { class: 'a', text: 'Scan again', onclick: () => runScan(email) }),
        el('button', { class: 'a primary', text: 'Full report', onclick: () => send({ type: 'openApp', path: `/dashboard/scan-history?scan=${result.scanId}` }) })
      ])
    );
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${result.riskScore}%`; }));
  }

  function renderError(body, message) {
    body.append(
      el('p', { class: 'err', text: message }),
      el('div', { class: 'actions' }, [el('button', { class: 'a primary', text: 'Open PhishGuardX', onclick: () => send({ type: 'openApp', path: '/login' }) })])
    );
  }

  async function runScan(email, button) {
    const data = email || extract();
    if (!data) return;
    if (button) {
      button.disabled = true;
      button.innerHTML = '<span class="spin"></span> Scanning...';
    }
    const res = await send({ type: 'scanEmail', payload: { subject: data.subject, sender: data.sender, body: data.body } });
    if (button) {
      button.disabled = false;
      button.innerHTML = `${SHIELD_SVG} Scan with PhishGuardX`;
    }
    showPanel((body) => (res.ok ? renderResult(body, res.data, data) : renderError(body, res.error)));
  }

  /* ------------------------------ button injection ------------------------------ */

  function injectButton(email) {
    const container = email.anchor.parentElement;
    if (!container || container.querySelector('.phishguardx-btn-host')) return;
    const host = el('span', { class: 'phishguardx-btn-host' });
    const root = host.attachShadow({ mode: 'open' });
    root.append(el('style', { text: STYLE }));
    const button = el('button', { class: 'btn', title: 'Scan this email for phishing' });
    button.innerHTML = `${SHIELD_SVG} Scan with PhishGuardX`;
    button.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      runScan(null, button);
    });
    root.append(button);
    email.anchor.insertAdjacentElement('afterend', host);
  }

  async function check() {
    const email = extract();
    if (!email || !email.body) return;
    injectButton(email);
    const key = `${email.subject}|${email.sender}|${email.body.length}`;
    if (preferences?.extensionAutoScan && !autoScanned.has(key)) {
      autoScanned.add(key);
      runScan(email);
    }
  }

  let timer = null;
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(check, 400);
  });

  (async () => {
    const session = await send({ type: 'session' });
    if (session.ok && session.data.signedIn) {
      const prefs = await send({ type: 'preferences' });
      if (prefs.ok) preferences = prefs.data;
    }
    observer.observe(document.body, { childList: true, subtree: true });
    check();
  })();

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.preferences) preferences = changes.preferences.newValue || null;
  });
})();

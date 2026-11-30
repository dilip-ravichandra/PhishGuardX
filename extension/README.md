# PhishGuardX Browser Extension (Chrome / Edge, Manifest V3)

Scan emails where you read them, check links before you click, and keep every
result synced with your PhishGuardX dashboard.

## Features

| Where | What it does |
|---|---|
| **Gmail** (`mail.google.com`) and **Outlook on the web** (`outlook.live.com`, `outlook.office.com`) | Adds a **Scan with PhishGuardX** button next to the subject of any opened email. Shows an animated verdict card (risk score, top indicators, risky links) with a link to the full report. |
| **Auto-scan** | When enabled (popup toggle or web Settings), opened emails are scanned automatically - each email once per session. |
| **Right-click → Check this link with PhishGuardX** | Runs the link through threat intelligence (look-alike brands, TLD, DNS, domain age...) and shows a desktop notification. Works on any website. |
| **Right-click → Scan selected text** | Scans any highlighted text (e.g. an email in another webmail) with the trained model. |
| **Toolbar badge** | `!` phishing · `?` suspicious · `✓` safe for the last scan. |
| **Popup** | Sign in, live stats, quick URL/domain check, recent scans, auto-scan toggle, open dashboard. |
| **Web app bridge** | The dashboard detects the installed extension and shows it as connected. |

Every scan is saved to your account, so it appears in **Scan History**, **Reports** and the dashboard charts.

## Install (developer mode)

1. Start the backend (`http://localhost:4000`) and the web app (`http://localhost:5173`).
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select this `extension/` folder.
4. Pin PhishGuardX in the toolbar, open the popup and sign in with your PhishGuardX account.
5. Open an email in Gmail or Outlook web → click **Scan with PhishGuardX**.

Using a different server? Open the popup → **Server settings** and change the API / web-app URLs
(also add the new API origin to `host_permissions` in `manifest.json`).

## Security design

- All API calls happen in the background service worker; content scripts never see the token.
- The access token is kept in `chrome.storage.session` (memory only, cleared when the browser closes). Your password is sent once to `/auth/login` and never stored.
- Expired sessions refresh silently via the httpOnly refresh cookie when the browser allows it, otherwise the popup asks you to sign in again.
- In-page UI is rendered in Shadow DOM; email/API content is only ever inserted as text (never HTML).
- Minimal permissions: `storage`, `contextMenus`, `notifications`, plus host access to the PhishGuardX API only.

## Files

```
manifest.json            MV3 manifest
src/background.js        service worker: auth, API calls, context menus, badge
src/content/mail.js      Gmail / Outlook integration (button, extraction, result card)
src/webapp-bridge.js     tells the web app the extension is installed
popup/                   toolbar popup (HTML/CSS/JS)
icons/                   16/32/48/128 px icons
```

// Lets the PhishGuardX web app detect that the extension is installed
// (see frontend/src/utils/extension.ts). Exposes only the version number.
(() => {
  const version = chrome.runtime.getManifest().version;
  document.documentElement.dataset.phishguardExtension = version;
  window.dispatchEvent(new CustomEvent('phishguard-extension-ready', { detail: { version } }));
})();

import { useEffect, useState } from 'react';

/**
 * The PhishGuardX browser extension's content script marks the web app's
 * <html> element with data-phishguard-extension="<version>" (see
 * extension/src/webapp-bridge.js). Returns the version, or null if absent.
 */
export function useExtensionStatus(): string | null {
  const read = () => document.documentElement.dataset.phishguardExtension ?? null;
  const [version, setVersion] = useState<string | null>(read);

  useEffect(() => {
    const update = () => setVersion(read());
    window.addEventListener('phishguard-extension-ready', update);
    // Content scripts load slightly after the page, so poll briefly too.
    const timer = window.setInterval(update, 1000);
    const stop = window.setTimeout(() => window.clearInterval(timer), 8000);
    return () => {
      window.removeEventListener('phishguard-extension-ready', update);
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, []);

  return version;
}

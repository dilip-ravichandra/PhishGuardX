import { promises as dns } from 'node:dns';
import { isIP } from 'node:net';
import axios from 'axios';
import { config } from '../config/env';
import { ValidationError } from '../utils/errors';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info';
export type IndicatorType = 'url' | 'domain' | 'ip' | 'email';
export type ThreatVerdict = 'malicious' | 'suspicious' | 'clean';

export interface ThreatCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  weight: number;
}

export interface ThreatReport {
  indicator: string;
  type: IndicatorType;
  host: string;
  registrableDomain: string;
  score: number;
  verdict: ThreatVerdict;
  checks: ThreatCheck[];
  dns: { a: string[]; mx: string[]; spf: string | null; dmarc: string | null; resolves: boolean };
  whois: { registered: string | null; ageDays: number | null; registrar: string | null } | null;
  providers: Array<{ name: string; status: 'used' | 'not_configured' | 'error'; summary: string }>;
  checkedAt: string;
}

const SUSPICIOUS_TLDS = new Set([
  'tk', 'ml', 'ga', 'cf', 'gq', 'xyz', 'top', 'click', 'link', 'work', 'zip', 'mov', 'country', 'kim',
  'science', 'party', 'gdn', 'loan', 'men', 'racing', 'review', 'stream', 'download', 'icu', 'buzz', 'rest', 'fit'
]);
const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'buff.ly', 'is.gd', 'rebrand.ly', 'cutt.ly', 'shorturl.at', 'rb.gy', 'tiny.cc'
]);
const MULTI_PART_SUFFIXES = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'co.in', 'net.in', 'org.in', 'co.jp', 'com.br', 'co.nz', 'com.sg', 'co.za'
]);
/** Brand -> registrable domains it legitimately sends from. */
const BRANDS: Record<string, string[]> = {
  paypal: ['paypal.com'], apple: ['apple.com', 'icloud.com'], amazon: ['amazon.com', 'amazon.in', 'amazon.co.uk'],
  microsoft: ['microsoft.com', 'live.com', 'outlook.com', 'office.com'], google: ['google.com', 'gmail.com'],
  facebook: ['facebook.com', 'facebookmail.com'], netflix: ['netflix.com'], instagram: ['instagram.com'],
  linkedin: ['linkedin.com'], dropbox: ['dropbox.com'], docusign: ['docusign.com', 'docusign.net'],
  outlook: ['outlook.com'], office365: ['office.com'], wellsfargo: ['wellsfargo.com'], chase: ['chase.com'],
  bankofamerica: ['bankofamerica.com'], dhl: ['dhl.com'], fedex: ['fedex.com'], usps: ['usps.com'],
  adobe: ['adobe.com'], yahoo: ['yahoo.com'], coinbase: ['coinbase.com'], binance: ['binance.com'],
  hdfcbank: ['hdfcbank.com'], icicibank: ['icicibank.com'], onlinesbi: ['onlinesbi.sbi', 'sbi.co.in']
};

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

function deLeet(s: string): string {
  return s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/4/g, 'a').replace(/rn/g, 'm');
}

export function registrableDomain(host: string): string {
  const parts = host.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  return MULTI_PART_SUFFIXES.has(lastTwo) ? parts.slice(-3).join('.') : lastTwo;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

interface ParsedIndicator {
  type: IndicatorType;
  host: string;
  url: URL | null;
}

export function parseIndicator(raw: string): ParsedIndicator {
  const input = raw.trim();
  if (!input) throw new ValidationError('Enter a URL, domain, IP address or email address');
  if (isIP(input)) return { type: 'ip', host: input, url: null };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)) return { type: 'email', host: input.split('@')[1].toLowerCase(), url: null };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input) || input.includes('/')) {
    try {
      const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `http://${input}`);
      return { type: 'url', host: url.hostname.toLowerCase(), url };
    } catch {
      throw new ValidationError('That does not look like a valid URL');
    }
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(input)) return { type: 'domain', host: input.toLowerCase(), url: null };
  throw new ValidationError('Enter a URL, domain, IP address or email address');
}

// Some machines point Node's resolver at a local stub that refuses queries
// (ECONNREFUSED). Fall back to public resolvers so DNS checks still work.
const publicResolver = new dns.Resolver({ timeout: 2500, tries: 1 });
publicResolver.setServers(['1.1.1.1', '8.8.8.8']);
const RESOLVER_FAILURES = new Set(['ECONNREFUSED', 'ETIMEOUT', 'ESERVFAIL', 'ECONNRESET', 'EREFUSED']);

async function resolveWithFallback<T>(fn: (r: Pick<typeof dns, 'resolve4' | 'resolveMx' | 'resolveTxt'>) => Promise<T>): Promise<T> {
  try {
    return await withTimeout(fn(dns), 3000);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? (error instanceof Error ? error.message : '');
    if (RESOLVER_FAILURES.has(code) || code === 'timeout') return withTimeout(fn(publicResolver), 3000);
    throw error;
  }
}

async function lookupDns(host: string, domain: string) {
  const [a, mx, txt, dmarc] = await Promise.allSettled([
    resolveWithFallback((r) => r.resolve4(host)),
    resolveWithFallback((r) => r.resolveMx(domain)),
    resolveWithFallback((r) => r.resolveTxt(domain)),
    resolveWithFallback((r) => r.resolveTxt(`_dmarc.${domain}`))
  ]);
  const flat = (r: PromiseSettledResult<string[][]>) => (r.status === 'fulfilled' ? r.value.map((c) => c.join('')) : []);
  return {
    a: a.status === 'fulfilled' ? a.value : [],
    mx: mx.status === 'fulfilled' ? mx.value.map((m) => m.exchange) : [],
    spf: flat(txt).find((t) => t.toLowerCase().startsWith('v=spf1')) ?? null,
    dmarc: flat(dmarc).find((t) => t.toLowerCase().startsWith('v=dmarc1')) ?? null,
    resolves: a.status === 'fulfilled' && a.value.length > 0
  };
}

async function lookupRdap(domain: string) {
  try {
    const { data } = await axios.get(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      timeout: 6000,
      headers: { Accept: 'application/rdap+json' }
    });
    const reg = (data.events ?? []).find((e: { eventAction: string }) => e.eventAction === 'registration');
    const registrarEntity = (data.entities ?? []).find((e: { roles?: string[] }) => e.roles?.includes('registrar'));
    const registrar =
      registrarEntity?.vcardArray?.[1]?.find((v: unknown[]) => v[0] === 'fn')?.[3] ?? registrarEntity?.handle ?? null;
    const registered = reg?.eventDate ?? null;
    const ageDays = registered ? Math.floor((Date.now() - new Date(registered).getTime()) / 86_400_000) : null;
    return { registered, ageDays, registrar };
  } catch {
    return null;
  }
}

export interface AnalyzeOptions {
  /** Skip slow network lookups (RDAP + third-party providers); used for in-email URL checks. */
  fast?: boolean;
}

export async function analyzeIndicator(raw: string, options: AnalyzeOptions = {}): Promise<ThreatReport> {
  const parsed = parseIndicator(raw);
  const { type, host, url } = parsed;
  const domain = type === 'ip' ? host : registrableDomain(host);
  const checks: ThreatCheck[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string, weight = 0) =>
    checks.push({ id, label, status, detail, weight });

  // --- Structural heuristics -------------------------------------------------
  if (type === 'url' && url) {
    if (isIP(host)) add('ip-host', 'IP address used as host', 'fail', `The link points to a raw IP (${host}) instead of a domain.`, 30);
    if (url.protocol === 'http:') add('no-https', 'Unencrypted HTTP', 'warn', 'The link does not use HTTPS.', 10);
    else add('https', 'HTTPS', 'pass', 'The link uses HTTPS.');
    if (url.username || raw.includes('@')) add('at-sign', '"@" in URL', 'fail', 'Text before "@" in a URL is ignored by browsers - a classic disguise trick.', 25);
    if (raw.length > 120) add('long-url', 'Very long URL', 'warn', `URL is ${raw.length} characters long, often used to hide the real destination.`, 8);
    if (SHORTENERS.has(host)) add('shortener', 'URL shortener', 'warn', `${host} hides the final destination.`, 15);
    if (/(login|signin|verify|account|secure|update|wallet|password)/i.test(url.pathname + url.search))
      add('cred-path', 'Credential-themed path', 'warn', 'The path contains login/verify/account wording.', 10);
  }

  if (type !== 'ip') {
    const tld = host.split('.').pop() ?? '';
    if (SUSPICIOUS_TLDS.has(tld)) add('tld', 'High-abuse TLD', 'fail', `.${tld} domains are disproportionately used for phishing.`, 20);
    else add('tld', 'Top-level domain', 'pass', `.${tld} is not on the high-abuse list.`);
    if (host.includes('xn--')) add('punycode', 'Punycode / look-alike characters', 'fail', 'The domain uses internationalized characters that can imitate other brands.', 25);
    const subdomains = host.split('.').length - domain.split('.').length;
    if (subdomains >= 3) add('subdomains', 'Excessive subdomains', 'warn', `${subdomains} subdomain levels before ${domain}.`, 10);
    if ((domain.match(/-/g) ?? []).length >= 2) add('hyphens', 'Multiple hyphens', 'warn', 'Hyphen-heavy domains are common in phishing kits.', 8);

    // Brand impersonation / typosquatting
    const label = domain.split('.')[0];
    const normalizedLabel = deLeet(label);
    const hostNormalized = deLeet(host.replace(/[.-]/g, ''));
    let brandHit = false;
    for (const [brand, official] of Object.entries(BRANDS)) {
      if (official.includes(domain)) {
        add('brand-official', 'Official brand domain', 'pass', `${domain} is an official ${brand} domain.`);
        brandHit = true;
        break;
      }
      const distance = levenshtein(normalizedLabel, brand);
      if (brand.length >= 4 && normalizedLabel !== label && normalizedLabel.includes(brand) && !label.includes(brand)) {
        add('typosquat', 'Character-substitution look-alike', 'fail', `"${label}" imitates "${brand}" using look-alike characters.`, 35);
        brandHit = true;
        break;
      }
      if (brand.length >= 5 && distance > 0 && distance <= 2) {
        add('typosquat', 'Typosquatted brand', 'fail', `"${label}" is ${distance} character(s) away from "${brand}".`, 35);
        brandHit = true;
        break;
      }
      if (brand.length >= 5 && hostNormalized.includes(brand)) {
        add('brand-mention', 'Brand name on non-brand domain', 'fail', `Mentions "${brand}" but is not hosted on ${official.join(' / ')}.`, 30);
        brandHit = true;
        break;
      }
    }
    if (!brandHit) add('brand', 'Brand impersonation', 'pass', 'No impersonation of a well-known brand detected.');
  }

  // --- Live DNS ----------------------------------------------------------------
  const dnsInfo =
    type === 'ip'
      ? { a: [host], mx: [], spf: null, dmarc: null, resolves: true }
      : await lookupDns(host, domain);
  if (type !== 'ip') {
    if (!dnsInfo.resolves) add('dns', 'Domain does not resolve', 'warn', `${host} does not resolve to an address (offline, parked or taken down).`, 10);
    else add('dns', 'DNS resolution', 'pass', `Resolves to ${dnsInfo.a.slice(0, 3).join(', ')}.`);
    if (type === 'email' || type === 'domain') {
      add('spf', 'SPF record', dnsInfo.spf ? 'pass' : 'warn', dnsInfo.spf ?? 'No SPF record - anyone can spoof mail from this domain.', dnsInfo.spf ? 0 : 8);
      add('dmarc', 'DMARC policy', dnsInfo.dmarc ? 'pass' : 'warn', dnsInfo.dmarc ?? 'No DMARC policy published.', dnsInfo.dmarc ? 0 : 6);
    }
  }

  // --- Domain age (RDAP, free & keyless) ---------------------------------------
  let whois: ThreatReport['whois'] = null;
  if (!options.fast && type !== 'ip') {
    whois = await lookupRdap(domain);
    if (whois?.ageDays != null) {
      if (whois.ageDays < 30) add('age', 'Newly registered domain', 'fail', `Registered only ${whois.ageDays} day(s) ago.`, 30);
      else if (whois.ageDays < 180) add('age', 'Young domain', 'warn', `Registered ${whois.ageDays} days ago.`, 12);
      else add('age', 'Domain age', 'pass', `Registered ${Math.floor(whois.ageDays / 365)} year(s) ago.`);
    } else {
      add('age', 'Domain age', 'info', 'Registration date unavailable from RDAP.');
    }
  }

  // --- Optional reputation providers ---------------------------------------------
  const providers: ThreatReport['providers'] = [];
  if (!options.fast) {
    if (config.threatIntel.virusTotalKey && type !== 'ip') {
      try {
        const { data } = await axios.get(`https://www.virustotal.com/api/v3/domains/${domain}`, {
          headers: { 'x-apikey': config.threatIntel.virusTotalKey },
          timeout: 8000
        });
        const stats = data.data?.attributes?.last_analysis_stats ?? {};
        const bad = (stats.malicious ?? 0) + (stats.suspicious ?? 0);
        providers.push({ name: 'VirusTotal', status: 'used', summary: `${stats.malicious ?? 0} malicious / ${stats.suspicious ?? 0} suspicious engine verdicts` });
        if (bad > 0) add('virustotal', 'VirusTotal detections', 'fail', `${bad} security vendors flag ${domain}.`, Math.min(50, 15 + bad * 5));
      } catch {
        providers.push({ name: 'VirusTotal', status: 'error', summary: 'Lookup failed' });
      }
    } else {
      providers.push({ name: 'VirusTotal', status: 'not_configured', summary: 'Add VIRUSTOTAL_API_KEY to backend/.env to enable' });
    }
    if (config.threatIntel.abuseIpDbKey && type === 'ip') {
      try {
        const { data } = await axios.get('https://api.abuseipdb.com/api/v2/check', {
          params: { ipAddress: host, maxAgeInDays: 90 },
          headers: { Key: config.threatIntel.abuseIpDbKey, Accept: 'application/json' },
          timeout: 8000
        });
        const score = data.data?.abuseConfidenceScore ?? 0;
        providers.push({ name: 'AbuseIPDB', status: 'used', summary: `Abuse confidence ${score}%` });
        if (score >= 25) add('abuseipdb', 'AbuseIPDB reports', 'fail', `Abuse confidence score ${score}%.`, Math.min(50, score / 2));
      } catch {
        providers.push({ name: 'AbuseIPDB', status: 'error', summary: 'Lookup failed' });
      }
    } else {
      providers.push({ name: 'AbuseIPDB', status: 'not_configured', summary: type === 'ip' ? 'Add ABUSEIPDB_API_KEY to backend/.env to enable' : 'Used for IP lookups only' });
    }
  }

  const score = Math.min(100, checks.reduce((sum, c) => sum + c.weight, 0));
  const verdict: ThreatVerdict = score >= 60 ? 'malicious' : score >= 30 ? 'suspicious' : 'clean';

  return {
    indicator: raw.trim(),
    type,
    host,
    registrableDomain: domain,
    score,
    verdict,
    checks,
    dns: dnsInfo,
    whois,
    providers,
    checkedAt: new Date().toISOString()
  };
}

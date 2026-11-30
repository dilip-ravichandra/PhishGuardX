import { analyzeIndicator, type ThreatVerdict } from './threat-intel.service';
import type { ParsedEmail } from './email-parser.service';

export interface LinkVerdict {
  url: string;
  host: string;
  score: number;
  verdict: ThreatVerdict;
  reasons: string[];
}

export interface TechnicalAnalysis {
  senderDomain: string;
  authentication: { spf: string; dkim: string; dmarc: string; source: 'headers' | 'dns' | 'none' };
  senderDomainRecords: { spf: string | null; dmarc: string | null } | null;
  displayNameSpoof: string | null;
  links: LinkVerdict[];
}

export interface TechnicalOutcome {
  analysis: TechnicalAnalysis;
  indicators: Array<{ label: string; severity: 'high' | 'medium' | 'low'; explanation: string }>;
  riskBoost: number;
  minRisk: number;
}

const DISPLAY_BRANDS = ['paypal', 'apple', 'amazon', 'microsoft', 'google', 'netflix', 'facebook', 'instagram', 'linkedin', 'dropbox', 'docusign', 'dhl', 'fedex', 'usps', 'chase', 'wells fargo', 'bank of america', 'coinbase', 'office 365', 'outlook'];

function senderParts(sender: string): { display: string; address: string; domain: string } {
  const angle = sender.match(/^(.*)<([^>]+)>/);
  const address = (angle ? angle[2] : sender).trim().toLowerCase();
  const display = (angle ? angle[1] : '').replace(/"/g, '').trim();
  const domain = address.includes('@') ? address.split('@')[1] : '';
  return { display, address, domain };
}

function authValue(text: string, key: string): string {
  const m = text.match(new RegExp(`${key}=([a-z]+)`, 'i'));
  if (m) return m[1].toLowerCase();
  if (key === 'spf') {
    const spf = text.match(/^\s*(pass|fail|softfail|neutral|none|temperror|permerror)\b/im);
    if (spf) return spf[1].toLowerCase();
  }
  return 'unknown';
}

export async function analyzeEmailTechnical(parsed: ParsedEmail): Promise<TechnicalOutcome> {
  const indicators: TechnicalOutcome['indicators'] = [];
  let riskBoost = 0;
  let minRisk = 0;
  const { display, address, domain } = senderParts(parsed.sender);

  // 1) Authentication-Results headers (present in .eml exports)
  let authentication: TechnicalAnalysis['authentication'] = { spf: 'unknown', dkim: 'unknown', dmarc: 'unknown', source: 'none' };
  if (parsed.authResults) {
    authentication = {
      spf: authValue(parsed.authResults, 'spf'),
      dkim: authValue(parsed.authResults, 'dkim'),
      dmarc: authValue(parsed.authResults, 'dmarc'),
      source: 'headers'
    };
    for (const key of ['spf', 'dkim', 'dmarc'] as const) {
      if (['fail', 'softfail', 'permerror'].includes(authentication[key])) {
        indicators.push({
          label: `${key.toUpperCase()} ${authentication[key]}`,
          severity: 'high',
          explanation: `The receiving server reported ${key.toUpperCase()}=${authentication[key]} - the sender is likely not who they claim to be.`
        });
        riskBoost += 15;
      }
    }
  }

  // 2) Sender domain DNS records + brand impersonation (fast, keyless)
  let senderDomainRecords: TechnicalAnalysis['senderDomainRecords'] = null;
  if (address.includes('@')) {
    try {
      const report = await analyzeIndicator(address, { fast: true });
      senderDomainRecords = { spf: report.dns.spf, dmarc: report.dns.dmarc };
      if (authentication.source === 'none') authentication = { ...authentication, source: 'dns' };
      const impersonation = report.checks.find((c) => ['typosquat', 'brand-mention'].includes(c.id) && c.status === 'fail');
      if (impersonation) {
        indicators.push({ label: 'Sender domain impersonates a brand', severity: 'high', explanation: impersonation.detail });
        minRisk = Math.max(minRisk, 70);
      }
      const badTld = report.checks.find((c) => c.id === 'tld' && c.status === 'fail');
      if (badTld) {
        indicators.push({ label: 'Sender uses a high-abuse TLD', severity: 'medium', explanation: badTld.detail });
        riskBoost += 8;
      }
    } catch {
      /* invalid sender format - ignore */
    }
  }

  // 3) Display-name spoofing: "PayPal Support" <x@unrelated.com>
  let displayNameSpoof: string | null = null;
  const brandInName = DISPLAY_BRANDS.find((b) => display.toLowerCase().includes(b));
  if (brandInName && domain && !domain.replace(/[^a-z]/g, '').includes(brandInName.replace(/\s/g, ''))) {
    displayNameSpoof = `Display name mentions "${brandInName}" but the address is @${domain}`;
    indicators.push({ label: 'Display-name spoofing', severity: 'high', explanation: displayNameSpoof });
    minRisk = Math.max(minRisk, 65);
  }

  // 4) Every link through threat intel (fast mode, parallel, max 6)
  const linkResults = await Promise.allSettled(parsed.urls.slice(0, 6).map((u) => analyzeIndicator(u, { fast: true })));
  const links: LinkVerdict[] = [];
  for (const r of linkResults) {
    if (r.status !== 'fulfilled') continue;
    const rep = r.value;
    links.push({
      url: rep.indicator,
      host: rep.host,
      score: rep.score,
      verdict: rep.verdict,
      reasons: rep.checks.filter((c) => c.weight > 0).map((c) => c.label)
    });
  }
  const worst = links.reduce<LinkVerdict | null>((w, l) => (!w || l.score > w.score ? l : w), null);
  if (worst && worst.verdict === 'malicious') {
    indicators.push({
      label: 'Malicious link detected',
      severity: 'high',
      explanation: `${worst.host}: ${worst.reasons.join(', ')}`
    });
    minRisk = Math.max(minRisk, 70);
  } else if (worst && worst.verdict === 'suspicious') {
    indicators.push({ label: 'Suspicious link', severity: 'medium', explanation: `${worst.host}: ${worst.reasons.join(', ')}` });
    riskBoost += 10;
  }

  return {
    analysis: { senderDomain: domain, authentication, senderDomainRecords, displayNameSpoof, links },
    indicators,
    riskBoost,
    minRisk
  };
}

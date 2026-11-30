import { parseIndicator, registrableDomain } from '../../src/services/threat-intel.service';
import { analyzeAttachment } from '../../src/services/attachment-analysis.service';
import { parsePastedText } from '../../src/services/email-parser.service';

describe('threat-intel: parseIndicator', () => {
  it('detects URLs, domains, IPs and email addresses', () => {
    expect(parseIndicator('https://evil.example.xyz/login').type).toBe('url');
    expect(parseIndicator('example.com').type).toBe('domain');
    expect(parseIndicator('8.8.8.8').type).toBe('ip');
    const email = parseIndicator('Support@Micros0ft-Help.com');
    expect(email.type).toBe('email');
    expect(email.host).toBe('micros0ft-help.com');
  });

  it('treats a bare host with a path as a URL', () => {
    const parsed = parseIndicator('bit.ly/abc123');
    expect(parsed.type).toBe('url');
    expect(parsed.host).toBe('bit.ly');
  });

  it('rejects empty or nonsense input', () => {
    expect(() => parseIndicator('   ')).toThrow();
    expect(() => parseIndicator('not a domain')).toThrow();
  });
});

describe('threat-intel: registrableDomain', () => {
  it('strips subdomains', () => {
    expect(registrableDomain('login.paypal.com.secure-check.xyz')).toBe('secure-check.xyz');
    expect(registrableDomain('mail.google.com')).toBe('google.com');
  });

  it('keeps multi-part public suffixes', () => {
    expect(registrableDomain('www.bbc.co.uk')).toBe('bbc.co.uk');
    expect(registrableDomain('shop.example.com.au')).toBe('example.com.au');
  });
});

describe('attachment analysis', () => {
  it('flags an executable disguised as a PDF as malicious', async () => {
    const report = await analyzeAttachment('invoice.pdf', Buffer.from('MZ\x90\x00 fake pe header', 'latin1'));
    expect(report.detectedType).toContain('executable');
    expect(report.verdict).toBe('malicious');
    expect(report.checks.map((c) => c.id)).toContain('disguised');
  });

  it('flags macro-enabled documents', async () => {
    const report = await analyzeAttachment('Salary_2026.docm', Buffer.from('PK\x03\x04 zip content', 'latin1'));
    expect(report.checks.map((c) => c.id)).toContain('macro');
    expect(report.score).toBeGreaterThanOrEqual(30);
  });

  it('detects HTML attachments containing a password form', async () => {
    const html = '<!doctype html><html><form action="https://x"><input type="password"></form></html>';
    const report = await analyzeAttachment('Secure_Message.html', Buffer.from(html));
    expect(report.checks.map((c) => c.id)).toEqual(expect.arrayContaining(['html', 'html-form']));
    expect(report.verdict).toBe('malicious');
  });

  it('treats a plain PNG as clean and hashes it', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const report = await analyzeAttachment('photo.png', png);
    expect(report.verdict).toBe('clean');
    expect(report.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('email parser: link and auth extraction', () => {
  it('extracts unique links and Authentication-Results lines from pasted text', () => {
    const parsed = parsePastedText(
      'Subject: Hi\nFrom: a@b.com\nAuthentication-Results: mx.example; spf=fail; dkim=none; dmarc=fail\n\nClick https://x.example/a, then https://x.example/a.'
    );
    expect(parsed.urls).toEqual(['https://x.example/a']);
    expect(parsed.authResults).toContain('spf=fail');
  });
});

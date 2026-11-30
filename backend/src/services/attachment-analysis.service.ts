import { createHash } from 'node:crypto';
import axios from 'axios';
import { config } from '../config/env';
import type { ThreatCheck, ThreatVerdict } from './threat-intel.service';

export interface AttachmentReport {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  md5: string;
  detectedType: string;
  declaredExtension: string;
  score: number;
  verdict: ThreatVerdict;
  checks: ThreatCheck[];
  providers: Array<{ name: string; status: 'used' | 'not_configured' | 'error'; summary: string }>;
  checkedAt: string;
}

const EXECUTABLE_EXT = new Set(['exe', 'scr', 'bat', 'cmd', 'com', 'pif', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'ps1', 'msi', 'hta', 'jar', 'lnk', 'reg', 'cpl', 'dll']);
const MACRO_EXT = new Set(['docm', 'xlsm', 'pptm', 'dotm', 'xltm', 'xlam', 'ppsm']);
const CONTAINER_EXT = new Set(['zip', 'rar', '7z', 'iso', 'img', 'gz', 'tar', 'cab']);
const HTML_EXT = new Set(['html', 'htm', 'shtml', 'svg']);

/** Identify the real file type from its first bytes (magic numbers), independent of the extension. */
function sniffType(buf: Buffer): string {
  const hex = buf.subarray(0, 8).toString('hex');
  const head = buf.subarray(0, 512).toString('latin1').toLowerCase();
  if (hex.startsWith('4d5a')) return 'Windows executable (PE)';
  if (hex.startsWith('25504446')) return 'PDF document';
  if (hex.startsWith('504b0304')) return 'ZIP container (also DOCX/XLSX/PPTX/JAR)';
  if (hex.startsWith('d0cf11e0')) return 'Legacy Office document (OLE)';
  if (hex.startsWith('526172211a07')) return 'RAR archive';
  if (hex.startsWith('377abcaf271c')) return '7-Zip archive';
  if (hex.startsWith('89504e47')) return 'PNG image';
  if (hex.startsWith('ffd8ff')) return 'JPEG image';
  if (hex.startsWith('7f454c46')) return 'Linux executable (ELF)';
  if (head.includes('<html') || head.includes('<!doctype html') || head.includes('<script')) return 'HTML document';
  if (head.includes('<svg')) return 'SVG image (can contain script)';
  return 'Unknown / text';
}

export async function analyzeAttachment(fileName: string, buf: Buffer): Promise<AttachmentReport> {
  const checks: ThreatCheck[] = [];
  const add = (id: string, label: string, status: ThreatCheck['status'], detail: string, weight = 0) =>
    checks.push({ id, label, status, detail, weight });

  const sha256 = createHash('sha256').update(buf).digest('hex');
  const md5 = createHash('md5').update(buf).digest('hex');
  const parts = fileName.toLowerCase().split('.');
  const ext = parts.length > 1 ? parts.pop()! : '';
  const detectedType = sniffType(buf);
  const content = buf.subarray(0, 2_000_000).toString('latin1');

  if (EXECUTABLE_EXT.has(ext)) add('executable', 'Executable file type', 'fail', `.${ext} files can run code on your computer.`, 45);
  if (detectedType.includes('executable') && !EXECUTABLE_EXT.has(ext))
    add('disguised', 'Disguised executable', 'fail', `Content is a ${detectedType} but the name ends in .${ext || '(none)'}.`, 70);
  if (parts.length >= 2 && /^(pdf|doc|docx|xls|xlsx|jpg|png|txt)$/.test(parts[parts.length - 1]) && (EXECUTABLE_EXT.has(ext) || HTML_EXT.has(ext)))
    add('double-ext', 'Double extension', 'fail', `"${fileName}" hides its real type behind a fake extension.`, 30);
  if (MACRO_EXT.has(ext)) add('macro', 'Macro-enabled Office file', 'fail', 'Macro-enabled documents are a top malware delivery method.', 35);
  if (detectedType.startsWith('Legacy Office') && /vba|macros|autoopen|document_open/i.test(content))
    add('macro-content', 'Embedded macros', 'fail', 'The document contains VBA macro markers.', 35);
  if (CONTAINER_EXT.has(ext)) add('container', 'Archive / disk image', 'warn', 'Archives and disk images are used to smuggle malware past filters.', 15);
  if (HTML_EXT.has(ext) || detectedType.startsWith('HTML') || detectedType.startsWith('SVG')) {
    add('html', 'HTML / SVG attachment', 'warn', 'HTML attachments are commonly used for local credential-phishing pages.', 20);
    if (/<form|password|type=["']?password/i.test(content)) add('html-form', 'Embedded login form', 'fail', 'The file contains a password form - a local fake login page.', 45);
    if (/atob\(|eval\(|unescape\(|document\.write\(/i.test(content)) add('obfuscation', 'Obfuscated script', 'fail', 'Script obfuscation functions detected.', 25);
  }
  if (detectedType === 'PDF document') {
    if (/\/JavaScript|\/JS\s/i.test(content)) add('pdf-js', 'PDF contains JavaScript', 'fail', 'Embedded JavaScript in PDFs is rarely legitimate.', 30);
    if (/\/OpenAction|\/Launch/i.test(content)) add('pdf-action', 'PDF auto-action', 'warn', 'The PDF triggers actions automatically when opened.', 15);
    const urls = content.match(/\/URI\s*\(([^)]+)\)/g) ?? [];
    if (urls.length) add('pdf-links', 'Links inside PDF', 'info', `${urls.length} embedded link(s).`);
  }
  if (buf.length === 0) add('empty', 'Empty file', 'warn', 'The file has no content.', 5);
  if (!checks.some((c) => c.weight > 0)) add('clean-structure', 'File structure', 'pass', `No risky traits found for a ${detectedType}.`);

  const providers: AttachmentReport['providers'] = [];
  if (config.threatIntel.virusTotalKey) {
    try {
      const { data } = await axios.get(`https://www.virustotal.com/api/v3/files/${sha256}`, {
        headers: { 'x-apikey': config.threatIntel.virusTotalKey },
        timeout: 8000,
        validateStatus: (s) => s === 200 || s === 404
      });
      if (data?.data) {
        const stats = data.data.attributes?.last_analysis_stats ?? {};
        providers.push({ name: 'VirusTotal', status: 'used', summary: `${stats.malicious ?? 0} engines flag this hash` });
        if ((stats.malicious ?? 0) > 0) add('vt-hash', 'Known malicious hash', 'fail', `${stats.malicious} antivirus engines detect this file.`, 60);
      } else {
        providers.push({ name: 'VirusTotal', status: 'used', summary: 'Hash not previously seen' });
      }
    } catch {
      providers.push({ name: 'VirusTotal', status: 'error', summary: 'Lookup failed' });
    }
  } else {
    providers.push({ name: 'VirusTotal', status: 'not_configured', summary: 'Add VIRUSTOTAL_API_KEY to enable hash reputation' });
  }

  const score = Math.min(100, checks.reduce((s, c) => s + c.weight, 0));
  return {
    fileName,
    sizeBytes: buf.length,
    sha256,
    md5,
    detectedType,
    declaredExtension: ext,
    score,
    verdict: score >= 60 ? 'malicious' : score >= 30 ? 'suspicious' : 'clean',
    checks,
    providers,
    checkedAt: new Date().toISOString()
  };
}

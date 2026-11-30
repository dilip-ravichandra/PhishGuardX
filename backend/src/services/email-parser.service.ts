import { simpleParser } from 'mailparser';

export interface ParsedEmail {
  subject: string;
  sender: string;
  recipient: string;
  date: string;
  body: string;
  hasAttachments: boolean;
  urlCount: number;
  /** Unique links found in the body (and HTML part for .eml), max 25. */
  urls: string[];
  /** Raw Authentication-Results / Received-SPF header text, if present. */
  authResults: string;
}

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

function countUrls(text: string): number {
  return (text.match(URL_RE) ?? []).length;
}

function extractUrls(text: string): string[] {
  return [...new Set((text.match(URL_RE) ?? []).map((u) => u.replace(/[).,;\]]+$/, '')))].slice(0, 25);
}

function headerText(value: unknown): string {
  if (!value) return '';
  if (Array.isArray(value)) return value.map(headerText).join('\n');
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && 'value' in (value as object)) return String((value as { value: unknown }).value);
  return String(value);
}

/**
 * Parse a .eml file buffer into structured fields.
 * Uses mailparser which handles MIME, encoding, and header folding.
 */
export async function parseEml(buffer: Buffer): Promise<ParsedEmail> {
  const parsed = await simpleParser(buffer);

  const sender = (parsed.from?.value[0]?.address ?? parsed.from?.text ?? '').trim();
  const recipient =
    (parsed.to && !Array.isArray(parsed.to) ? parsed.to.value[0]?.address ?? parsed.to.text : '') ?? '';
  const body = parsed.text ?? parsed.textAsHtml ?? '';
  const html = typeof parsed.html === 'string' ? parsed.html : '';
  const authResults = [headerText(parsed.headers.get('authentication-results')), headerText(parsed.headers.get('received-spf'))]
    .filter(Boolean)
    .join('\n');

  return {
    subject: parsed.subject ?? '',
    sender,
    recipient,
    date: parsed.date?.toISOString() ?? '',
    body,
    hasAttachments: (parsed.attachments?.length ?? 0) > 0,
    urlCount: countUrls(body),
    urls: extractUrls(`${body}\n${html}`),
    authResults
  };
}

/**
 * Parse a raw pasted email text (no MIME envelope).
 * Extracts a best-effort subject/sender from the first lines if they look
 * like headers, then treats the rest as the body.
 */
export function parsePastedText(text: string): ParsedEmail {
  const lines = text.split(/\r?\n/);
  let subject = '';
  let sender = '';
  let bodyStart = 0;

  // Very lightweight header scan for the first 20 lines only
  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const line = lines[i];
    const subjectMatch = line.match(/^[Ss]ubject:\s*(.+)/);
    const fromMatch = line.match(/^[Ff]rom:\s*(.+)/);
    if (subjectMatch) subject = subjectMatch[1].trim();
    if (fromMatch) sender = fromMatch[1].trim();
    // Blank line separates headers from body in RFC 5322
    if (line.trim() === '') {
      bodyStart = i + 1;
      break;
    }
  }

  const body = lines.slice(bodyStart).join('\n').trim();

  return {
    subject,
    sender,
    recipient: '',
    date: '',
    body: body || text, // fall back to full text if no blank-line separator found
    hasAttachments: false,
    urlCount: countUrls(text),
    urls: extractUrls(text),
    authResults: lines.filter((l) => /^(authentication-results|received-spf):/i.test(l)).join('\n')
  };
}

import { aiServiceClient } from '../ai/ai-service.client';
import { parsePastedText } from './email-parser.service';
import { analyzeEmailTechnical } from './email-technical.service';
import { analyzeIndicator } from './threat-intel.service';
import { computeVerdict } from './risk-scoring.service';
import { buildSummary } from './report.service';

export interface AssistantReply {
  reply: string;
  suggestions: string[];
  card?: { type: 'email' | 'indicator' | 'stats'; data: unknown };
}

interface Topic {
  keys: string[];
  answer: string;
  follow: string[];
}

const TOPICS: Topic[] = [
  {
    keys: ['what is phishing', 'phishing mean', 'define phishing', 'what\'s phishing'],
    answer:
      'Phishing is a social-engineering attack where someone impersonates a trusted sender to trick you into revealing credentials, paying money, or running malware.\n\n- **Email phishing** - mass messages pretending to be banks, couriers, IT\n- **Spear phishing** - tailored to you, using real names and context\n- **BEC / CEO fraud** - impersonating executives or suppliers to redirect payments\n- **Smishing / vishing / quishing** - the same trick over SMS, phone calls or QR codes',
    follow: ['How do I spot a phishing email?', 'What should I do if I clicked a link?']
  },
  {
    keys: ['spot', 'identify', 'recognize', 'recognise', 'signs', 'red flag', 'tell if', 'how to know', 'detect phishing'],
    answer:
      'The most reliable red flags:\n\n1. **Urgency or threats** - "account suspended", "within 24 hours"\n2. **Sender mismatch** - display name says a brand, the address/domain does not\n3. **Look-alike domains** - paypa1.com, micros0ft-support.net, brand as a subdomain\n4. **Requests for credentials, payment or gift cards**\n5. **Generic greetings** - "Dear Customer"\n6. **Unexpected attachments** - especially .zip, .html, .docm, or "enable content"\n7. **Links that don\'t match the text** - hover before you click\n\nPaste any suspicious email here and I\'ll analyse it.',
    follow: ['Explain SPF, DKIM and DMARC', 'What is CEO fraud?']
  },
  {
    keys: ['clicked', 'entered my password', 'gave my password', 'opened attachment', 'got phished', 'compromised', 'hacked', 'what do i do', 'what should i do'],
    answer:
      'Act quickly - minutes matter:\n\n1. **Disconnect** the device from the network if you opened an attachment.\n2. **Change the password** of the affected account from a trusted device, and anywhere you reused it.\n3. **Enable MFA** on that account (authenticator app or security key).\n4. **Sign out all sessions** (Settings -> Security in most services; in PhishGuardX, changing your password revokes other sessions).\n5. **Report it** to your IT/security team immediately - early reports stop lateral spread.\n6. If you entered card or bank details, **call your bank** using the number on your card.\n7. Watch for follow-up "support" calls - attackers often call pretending to help.',
    follow: ['How do I report phishing?', 'Why is MFA important?']
  },
  {
    keys: ['report phishing', 'how do i report', 'where to report', 'report it', 'report an email'],
    answer:
      'To report phishing:\n\n- Use your mail client\'s **Report phishing / Report junk** button - it trains your provider\'s filters.\n- Forward it to your **IT/security team** (as an attachment if possible, so headers are preserved).\n- Export the email as **.eml** and scan it in the Analysis Center to get a full PDF report you can share.\n- Don\'t reply to the sender and don\'t forward it to colleagues "to check".',
    follow: ['How do I export an email as .eml?', 'What is a risk score?']
  },
  {
    keys: ['spf', 'dkim', 'dmarc', 'email authentication', 'authentication-results'],
    answer:
      '**SPF, DKIM and DMARC** let receiving servers verify who really sent an email:\n\n- **SPF** - a DNS record listing which servers may send mail for a domain. `spf=fail` means an unauthorised server sent it.\n- **DKIM** - a cryptographic signature added by the sending server. `dkim=fail` means the message was altered or forged.\n- **DMARC** - the domain owner\'s policy (none / quarantine / reject) for mail that fails SPF/DKIM alignment.\n\nPhishGuardX reads these from the `Authentication-Results` header of .eml files and checks the sender domain\'s published SPF/DMARC records live. Try asking me to check a domain, e.g. *check example.com*.',
    follow: ['Check google.com', 'What are look-alike domains?']
  },
  {
    keys: ['ceo fraud', 'bec', 'business email compromise', 'gift card', 'wire transfer', 'invoice', 'bank details changed', 'payment redirect'],
    answer:
      '**Business Email Compromise (BEC)** targets money, not passwords:\n\n- "CEO" asks for gift cards or an urgent confidential transfer\n- A "supplier" announces new bank details for an invoice\n- Often no links or attachments - so filters miss it\n\n**Defence:** verify any payment or bank-detail change through a *second channel* (call a number you already have), and require two-person approval for new payees.',
    follow: ['How do I spot a phishing email?', 'Start an awareness quiz']
  },
  {
    keys: ['mfa', '2fa', 'two factor', 'two-factor', 'multi factor', 'authenticator', 'passkey'],
    answer:
      '**Multi-factor authentication** stops most account takeovers even when a password is stolen.\n\n- Best: **passkeys / hardware security keys** (phishing-resistant)\n- Good: **authenticator app** codes or push with number matching\n- Weakest: SMS codes (vulnerable to SIM swap) - but still far better than nothing\n\nNever approve an MFA prompt you didn\'t trigger, and never read a code to someone who calls you.',
    follow: ['What should I do if I clicked a link?', 'Password manager tips']
  },
  {
    keys: ['password manager', 'strong password', 'password tips', 'reuse'],
    answer:
      'Password hygiene that actually helps against phishing:\n\n- Use a **password manager** - it only autofills on the *real* domain, so it silently refuses to fill on a look-alike phishing site.\n- **Unique password per site** - one phish then can\'t unlock everything.\n- Long passphrases beat complex short passwords.\n- Turn on MFA everywhere it is offered.',
    follow: ['Why is MFA important?', 'How do I spot a phishing email?']
  },
  {
    keys: ['smishing', 'sms', 'text message', 'vishing', 'phone call', 'voice'],
    answer:
      '**Smishing** (SMS) and **vishing** (voice) use the same tricks: fake parcel fees, bank "fraud alerts", tax refunds, tech support.\n\n- Don\'t tap links in unexpected texts - open the official app instead.\n- Banks will never ask for your PIN, OTP or full password on a call.\n- Hang up and call back on the number from the official website or your card.',
    follow: ['What is quishing?', 'What should I do if I clicked a link?']
  },
  {
    keys: ['qr', 'quishing', 'qr code'],
    answer:
      '**Quishing** hides a phishing link inside a QR code so email filters can\'t read it - common in fake MFA-reset or parking-payment emails.\n\nUse the **QR Code** tab in the Analysis Center: upload a screenshot and PhishGuardX decodes it in your browser and runs the hidden link through threat intelligence before you ever open it.',
    follow: ['Check bit.ly', 'How do I spot a phishing email?']
  },
  {
    keys: ['attachment', 'macro', 'docm', 'enable content', 'zip', 'html attachment', '.exe'],
    answer:
      'Risky attachment types:\n\n- **Executables** (.exe, .scr, .js, .vbs, .lnk, .iso) - never open from email\n- **Macro documents** (.docm, .xlsm) or any document asking you to *Enable Content*\n- **HTML/SVG files** - often local fake login pages\n- **Password-protected .zip** - used to hide malware from scanners\n- **Double extensions** like `invoice.pdf.exe`\n\nUpload any attachment in the **Attachment** tab: PhishGuardX checks its real file type (magic bytes), macros, embedded scripts/forms and hash reputation.',
    follow: ['What is quishing?', 'What should I do if I clicked a link?']
  },
  {
    keys: ['risk score', 'score mean', 'how is the score', 'verdict', 'suspicious mean'],
    answer:
      'The **risk score (0-100)** combines:\n\n- **70%** - the trained machine-learning model\'s phishing probability\n- **30%** - deterministic rules (urgency, credential requests, suspicious URLs...)\n- **Boosts** from technical analysis: failed SPF/DKIM/DMARC, display-name spoofing, brand look-alike sender domains, malicious links\n\nVerdicts: **0-39 Safe**, **40-69 Suspicious**, **70-100 Phishing**.',
    follow: ['How was the model trained?', 'Show my stats']
  },
  {
    keys: ['model', 'trained', 'machine learning', 'accuracy', 'how does it work', 'ai work'],
    answer:
      'The detection model is a **TF-IDF (word + character n-grams) + Logistic Regression** classifier trained on **17,519 real labelled emails** (public phishing-email dataset), tuned on a validation split and evaluated on 1,752 emails it never saw:\n\n- Accuracy **99.0%**, F1 **0.987**, ROC-AUC **0.9996**\n\nEach phishing verdict lists the words that pushed the model hardest ("AI signal" indicators), so it is explainable rather than a black box.',
    follow: ['What is a risk score?', 'Show my stats']
  },
  {
    keys: ['extension', 'chrome', 'browser', 'gmail', 'outlook web'],
    answer:
      'The **PhishGuardX browser extension** scans emails right inside Gmail and Outlook on the web:\n\n- A **Scan with PhishGuardX** button appears on opened emails\n- Right-click any link or selected text -> *Check with PhishGuardX*\n- Results sync to your Scan History here\n\nLoad it from the `extension/` folder via chrome://extensions -> Developer mode -> Load unpacked, then sign in from the extension popup.',
    follow: ['How do I spot a phishing email?', 'Show my stats']
  },
  {
    keys: ['quiz', 'training', 'simulator', 'practice', 'test myself'],
    answer:
      'Open **Phishing Simulator** in the sidebar - it is an awareness-training quiz with realistic sample emails. Decide *phishing* or *safe* for each, then get your score with the exact red flags you missed. Your progress and per-category accuracy are tracked over time.',
    follow: ['How do I spot a phishing email?', 'Show my stats']
  }
];

const DEFAULT_SUGGESTIONS = ['How do I spot a phishing email?', 'Show my stats', 'Check paypa1-security.com', 'What should I do if I clicked a link?'];

function looksLikeEmail(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  return /^(subject|from):/im.test(text) || (text.length > 180 && lines.length >= 3);
}

function extractIndicator(text: string): string | null {
  const url = text.match(/https?:\/\/[^\s<>"']+/i);
  if (url) return url[0].replace(/[).,;]+$/, '');
  const email = text.match(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/);
  if (email) return email[0];
  const ip = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
  if (ip) return ip[0];
  const domain = text.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i);
  return domain ? domain[0] : null;
}

async function analyzeEmailText(text: string): Promise<AssistantReply> {
  const parsed = parsePastedText(text);
  const ai = await aiServiceClient.predict({ subject: parsed.subject, body: parsed.body, sender: parsed.sender });
  const tech = await analyzeEmailTechnical(parsed);
  const score = Math.min(100, Math.max(ai.risk_score + tech.riskBoost, tech.minRisk));
  const { verdict, riskScore } = computeVerdict({ ...ai, risk_score: score, prediction: score >= 50 ? 'phishing' : ai.prediction });
  const indicators = [...tech.indicators, ...ai.indicators];
  const label = verdict === 'phishing' ? 'PHISHING' : verdict === 'suspicious' ? 'SUSPICIOUS' : 'LIKELY SAFE';
  const reasons = indicators.slice(0, 5).map((i) => `- **${i.label}** - ${i.explanation}`).join('\n');
  const advice =
    verdict === 'legitimate'
      ? 'Nothing alarming found. Still confirm unexpected requests through a channel you trust.'
      : 'Do **not** click links, open attachments or reply. Report it to your security team, and if you already interacted, ask me "what should I do if I clicked a link?".';
  return {
    reply: `I analysed that email: **${label}** (risk ${riskScore}/100, model ${ai.model_version}).\n\n${reasons || '- No phishing indicators were triggered.'}\n\n${advice}\n\n_This analysis was not saved to your history - use the Analysis Center if you want a stored report._`,
    suggestions: ['What should I do if I clicked a link?', 'How do I report phishing?', 'Explain SPF, DKIM and DMARC'],
    card: { type: 'email', data: { verdict, riskScore, indicators: indicators.slice(0, 8) } }
  };
}

async function analyzeIndicatorText(indicator: string): Promise<AssistantReply> {
  const report = await analyzeIndicator(indicator);
  const bad = report.checks.filter((c) => c.weight > 0);
  const good = report.checks.filter((c) => c.status === 'pass').slice(0, 3);
  const lines = [
    `Threat-intel check for **${report.host}** (${report.type}): **${report.verdict.toUpperCase()}** - score ${report.score}/100.`,
    '',
    bad.length ? '**Warning signs:**\n' + bad.map((c) => `- ${c.label} - ${c.detail}`).join('\n') : '**No warning signs found.**',
    good.length ? '\n**Reassuring signals:**\n' + good.map((c) => `- ${c.label} - ${c.detail}`).join('\n') : '',
    report.whois?.ageDays != null ? `\nDomain age: ${report.whois.ageDays} days${report.whois.registrar ? ` (registrar: ${report.whois.registrar})` : ''}.` : ''
  ];
  return {
    reply: lines.filter(Boolean).join('\n'),
    suggestions: ['What are look-alike domains?', 'Explain SPF, DKIM and DMARC', 'How do I report phishing?'],
    card: { type: 'indicator', data: { host: report.host, verdict: report.verdict, score: report.score } }
  };
}

async function statsReply(userId: string, text: string): Promise<AssistantReply> {
  const days = /week|7/.test(text) ? 7 : /90|quarter|3 month/.test(text) ? 90 : 30;
  const s = await buildSummary(userId, days);
  const t = s.totals;
  const top = s.topIndicators.slice(0, 3).map((i) => `${i.label} (${i.count})`).join(', ');
  const reply =
    t.total === 0
      ? `You haven't scanned any emails in the last ${days} days. Paste one here or use the Analysis Center to get started.`
      : `Your last **${days} days**:\n\n- **${t.total}** emails scanned\n- **${t.phishing}** phishing, **${t.suspicious}** suspicious, **${t.legitimate}** safe\n- Average risk **${t.avgRisk}/100**, detection rate **${t.detectionRate}%**\n${top ? `- Most common indicators: ${top}\n` : ''}- Threat-intel lookups: ${s.threatLookups.total}${s.training.attempts ? `\n- Awareness quiz best score: ${s.training.best}%` : ''}\n\nFull charts and a PDF export are on the **Reports** page.`;
  return { reply, suggestions: ['What is a risk score?', 'How do I spot a phishing email?'], card: { type: 'stats', data: t } };
}

function knowledgeReply(text: string): AssistantReply | null {
  const lower = text.toLowerCase();
  let best: { topic: Topic; score: number } | null = null;
  for (const topic of TOPICS) {
    const score = topic.keys.reduce((s, k) => (lower.includes(k) ? s + k.length : s), 0);
    if (score > 0 && (!best || score > best.score)) best = { topic, score };
  }
  return best ? { reply: best.topic.answer, suggestions: best.topic.follow } : null;
}

export async function answer(userId: string, message: string): Promise<AssistantReply> {
  const text = message.trim();
  const lower = text.toLowerCase();

  if (/^(hi|hello|hey|help|start)\b/.test(lower) && text.length < 30) {
    return {
      reply:
        'Hi! I\'m the PhishGuardX security assistant. I can:\n\n- **Analyse an email** - paste it (headers + body)\n- **Check a link, domain, IP or sender address** - e.g. *check paypa1-security.com*\n- **Summarise your security stats** - *show my stats*\n- **Answer security questions** - SPF/DKIM/DMARC, CEO fraud, what to do after clicking a link...',
      suggestions: DEFAULT_SUGGESTIONS
    };
  }
  if (looksLikeEmail(text)) return analyzeEmailText(text);
  if (/(my )?(stats|statistics|summary|how many|my scans|dashboard|overview)/.test(lower)) return statsReply(userId, lower);

  const kb = knowledgeReply(text);
  const indicator = extractIndicator(text);
  if (indicator && (!kb || /\b(check|scan|is|safe|look up|lookup|analy[sz]e|verify)\b/.test(lower) || text.split(/\s+/).length <= 3)) {
    try {
      return await analyzeIndicatorText(indicator);
    } catch {
      /* not a valid indicator - fall through to knowledge base */
    }
  }
  if (kb) return kb;

  return {
    reply:
      'I\'m not sure about that one. I specialise in email and web security. Try pasting a suspicious email, asking me to check a link or domain, or one of the questions below.',
    suggestions: DEFAULT_SUGGESTIONS
  };
}

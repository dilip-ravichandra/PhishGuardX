/**
 * In-process port of the PhishGuardX hybrid classifier
 * (ai-service/app/inference/sklearn_model.py) so the backend can run the
 * trained model without the Python service - used for serverless hosting
 * (Vercel) and as an automatic fallback when the AI service is down.
 *
 * Weights come from backend/model/phishguard-model.json.gz, exported by
 * ai-service/training/export_model_json.py. The text pipeline mirrors
 * scikit-learn's TfidfVectorizer exactly (Python-style Unicode \w / \s / \b,
 * accent stripping, word + char_wb n-grams, sublinear tf, idf, L2 norm);
 * parity with Python is verified in tests/ai/embedded-model.test.ts.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

export interface EmbeddedIndicator {
  label: string;
  severity: 'high' | 'medium' | 'low';
  explanation: string;
}

export interface EmbeddedPrediction {
  prediction: 'phishing' | 'legitimate';
  confidence: number;
  risk_score: number;
  indicators: EmbeddedIndicator[];
  model_version: string;
}

interface VectorizerPayload {
  terms: string[];
  idf: number[];
  coef: number[];
  ngram: [number, number];
  analyzer: 'word' | 'char_wb';
  sublinearTf: boolean;
  stripAccents: string | null;
}

interface ModelPayload {
  version: string;
  intercept: number;
  word: VectorizerPayload;
  char: VectorizerPayload;
  report: Record<string, unknown>;
}

/* ----------------------- Python-compatible regex classes ----------------------- */

// Python str \w  = Unicode letters (L*) + numbers (N*) + underscore
const W = '[\\p{L}\\p{N}_]';
// Python str \s  = characters where str.isspace() is true
const PY_WS = '\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const S = `[${PY_WS}]`;
const NOT_S = `[^${PY_WS}]`;
// Python \b (Unicode-aware) - JS \b is ASCII-only, so emulate with lookarounds
const B = `(?:(?<=${W})(?!${W})|(?<!${W})(?=${W}))`;

const URL_RE = new RegExp(`https?://${NOT_S}+|www\\.${NOT_S}+`, 'giu');
const EMAIL_RE = new RegExp(`${B}[\\p{L}\\p{N}_.+-]+@[\\p{L}\\p{N}_-]+\\.[\\p{L}\\p{N}_.-]+${B}`, 'gu');
const NUM_RE = new RegExp(`${B}\\p{Nd}{4,}${B}`, 'gu');
const WS_RUN = new RegExp(`${S}+`, 'gu');
const WS_RUN_2 = new RegExp(`${S}${S}+`, 'gu');
const TOKEN_RE = new RegExp(`${W}{2,}`, 'gu');
const EDGE_WS = new RegExp(`^${S}+|${S}+$`, 'gu');

function pyStrip(s: string): string {
  return s.replace(EDGE_WS, '');
}

/** Python round() - round half to even. */
function pyRound(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** Python-style slicing by code points (not UTF-16 units). */
function sliceCodePoints(s: string, n: number): string {
  if (s.length <= n) return s;
  const cps = Array.from(s);
  return cps.length <= n ? s : cps.slice(0, n).join('');
}

/** Mirrors normalize() in training/train_sklearn.py and sklearn_model.py. */
export function normalize(text: string): string {
  let t = (text ?? '').replace(URL_RE, ' URLTOKEN ');
  t = t.replace(EMAIL_RE, ' EMAILTOKEN ');
  t = t.replace(NUM_RE, ' NUMTOKEN ');
  return pyStrip(t.replace(WS_RUN, ' ')).toLowerCase();
}

/** sklearn strip_accents_unicode: NFKD, then drop combining marks. */
function stripAccents(s: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(s)) return s;
  return s.normalize('NFKD').replace(/\p{M}/gu, '');
}

function wordFeatures(doc: string, v: VectorizerPayload): string[] {
  let text = doc.toLowerCase();
  if (v.stripAccents === 'unicode') text = stripAccents(text);
  const tokens = text.match(TOKEN_RE) ?? [];
  const [minN, maxN] = v.ngram;
  const out: string[] = [];
  for (let n = minN; n <= Math.min(maxN, tokens.length); n++) {
    if (n === 1) {
      out.push(...tokens);
      continue;
    }
    for (let i = 0; i + n <= tokens.length; i++) out.push(tokens.slice(i, i + n).join(' '));
  }
  return out;
}

function charWbFeatures(doc: string, v: VectorizerPayload): string[] {
  const text = doc.toLowerCase().replace(WS_RUN_2, ' ');
  const [minN, maxN] = v.ngram;
  const out: string[] = [];
  for (const word of text.split(WS_RUN)) {
    if (!word) continue;
    const w = Array.from(` ${word} `);
    const len = w.length;
    for (let n = minN; n <= maxN; n++) {
      let offset = 0;
      out.push(w.slice(offset, offset + n).join(''));
      while (offset + n < len) {
        offset += 1;
        out.push(w.slice(offset, offset + n).join(''));
      }
      if (offset === 0) break; // short word counted once, as in sklearn
    }
  }
  return out;
}

interface SparseVec {
  idx: number[];
  val: number[];
}

class TfidfVectorizer {
  private readonly vocab = new Map<string, number>();

  constructor(private readonly p: VectorizerPayload) {
    p.terms.forEach((t, i) => this.vocab.set(t, i));
  }

  get terms() {
    return this.p.terms;
  }

  get coef() {
    return this.p.coef;
  }

  transform(doc: string): SparseVec {
    const feats = this.p.analyzer === 'word' ? wordFeatures(doc, this.p) : charWbFeatures(doc, this.p);
    const counts = new Map<number, number>();
    for (const f of feats) {
      const i = this.vocab.get(f);
      if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    const idx: number[] = [];
    const val: number[] = [];
    let norm = 0;
    for (const [i, c] of counts) {
      const tf = this.p.sublinearTf ? Math.log(c) + 1 : c;
      const x = tf * this.p.idf[i];
      idx.push(i);
      val.push(x);
      norm += x * x;
    }
    norm = Math.sqrt(norm);
    if (norm > 0) for (let k = 0; k < val.length; k++) val[k] /= norm;
    return { idx, val };
  }

  dot(v: SparseVec): number {
    let s = 0;
    for (let k = 0; k < v.idx.length; k++) s += v.val[k] * this.p.coef[v.idx[k]];
    return s;
  }
}

/* ------------------------------- Rule engine -------------------------------- */
// Ported from ai-service/app/inference/rule_based.py (applied to lower-cased text)

interface Rule {
  label: string;
  severity: 'high' | 'medium' | 'low';
  weight: number;
  explanation: string;
  pattern: RegExp;
}

const RULES: Rule[] = [
  {
    label: 'Urgent action language', severity: 'high', weight: 35,
    explanation: 'Phishing emails frequently use urgency to pressure victims into clicking without thinking.',
    pattern: /\b(verify your account|account (will be|has been) (suspended|terminated|closed|locked)|immediate(ly)? (action|verify|confirm)|your account (is|has been) (compromised|hacked|suspended))\b/i
  },
  {
    label: 'Credential harvesting language', severity: 'high', weight: 35,
    explanation: 'Requests for credentials, passwords, or personal data in an email body are a primary phishing indicator.',
    pattern: /\b(enter your (password|username|credit card|social security|ssn|pin)|confirm your (password|login|credentials|details)|update your (payment|billing|credit card) information)\b/i
  },
  {
    label: 'Suspicious URL patterns', severity: 'high', weight: 35,
    explanation: 'URLs with IP addresses instead of domain names, or well-known brands in subdomains, are classic phishing infrastructure.',
    pattern: /(https?:\/\/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|https?:\/\/[^\s]*\.(tk|ml|ga|cf|gq|xyz|top|click|link)\/|http:\/\/[^\s]*(paypal|apple|amazon|microsoft|google|facebook)[^\s]*\.(com|net|org)\/[^\s]*login)/i
  },
  {
    label: 'Prize or reward lure', severity: 'high', weight: 35,
    explanation: 'Unrealistic prize offers are a hallmark of phishing and advance-fee fraud.',
    pattern: /\b(you have (won|been selected|been chosen)|congratulations.{0,30}(won|prize|winner)|claim your (prize|reward|gift|money))\b/i
  },
  {
    label: 'Suspicious sender phrasing', severity: 'medium', weight: 15,
    explanation: 'Impersonation of official services using non-matching sender domains is common in spear-phishing.',
    pattern: /\b(noreply@|no-reply@|security@|alert@|support@|helpdesk@|service@)[^\s]*\b/i
  },
  {
    label: 'Generic greeting', severity: 'medium', weight: 15,
    explanation: "Phishing emails often use generic greetings instead of the recipient's actual name.",
    pattern: /\b(dear (customer|user|valued customer|account holder|member)|dear sir or madam|to whom it may concern)\b/i
  },
  {
    label: 'Shortened or obfuscated URLs', severity: 'medium', weight: 15,
    explanation: 'URL shorteners hide the real destination, a common technique to bypass URL filters.',
    pattern: /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|buff\.ly|adf\.ly|is\.gd|cli\.gs|pic\.gd|DwarfURL\.com|ity\.im|q\.gs|lnkd\.in|db\.tt)/i
  },
  {
    label: 'Financial threat language', severity: 'medium', weight: 15,
    explanation: 'Threatening financial consequences (fees, penalties, charges) is used to panic recipients.',
    pattern: /\b(outstanding (balance|payment|charge|invoice)|(late|overdue) (fee|payment|charge)|failure to (pay|respond|act) (will|may) result)\b/i
  },
  {
    label: 'Request to click a link', severity: 'low', weight: 5,
    explanation: 'While common in legitimate emails too, combined with other indicators this raises risk.',
    pattern: /\b(click (here|below|the link)|follow (this|the) link)\b/i
  },
  {
    label: 'Attachment reference', severity: 'low', weight: 5,
    explanation: 'References to opening attachments raise risk when combined with urgency language.',
    pattern: /\b(open (the )?attachment|see (the )?attached|attached (is|are))\b/i
  }
];

const PLACEHOLDERS = ['urltoken', 'emailtoken', 'numtoken'];
const STOPWORDS = new Set([
  'the', 'you', 'your', 'yours', 'our', 'and', 'for', 'are', 'this', 'that', 'with', 'from', 'have', 'has',
  'will', 'can', 'all', 'any', 'not', 'but', 'was', 'were', 'been', 'its', 'his', 'her', 'they', 'them',
  'who', 'what', 'which', 'when', 'how', 'here', 'there', 'into', 'out', 'now', 'just', 'get',
  'more', 'than', 'then', 'also', 'only', 'very', 'such', 'some', 'may', 'per', 'via', 'one', 'new'
]);

/* --------------------------------- Model ------------------------------------ */

export class EmbeddedHybridModel {
  readonly version: string;
  readonly report: Record<string, unknown>;
  private readonly word: TfidfVectorizer;
  private readonly char: TfidfVectorizer;
  private readonly intercept: number;

  constructor(payload: ModelPayload) {
    this.version = `${payload.version}+rules`;
    this.report = payload.report;
    this.word = new TfidfVectorizer(payload.word);
    this.char = new TfidfVectorizer(payload.char);
    this.intercept = payload.intercept;
  }

  /** Raw ML phishing probability for an (un-normalized) text. */
  probability(text: string): number {
    const norm = normalize(sliceCodePoints(text, 20000));
    return this.probabilityOfNormalized(norm).prob;
  }

  private probabilityOfNormalized(norm: string) {
    const wordVec = this.word.transform(norm);
    const z = this.intercept + this.word.dot(wordVec) + this.char.dot(this.char.transform(norm));
    return { prob: 1 / (1 + Math.exp(-z)), wordVec };
  }

  private aiSignals(wordVec: SparseVec): EmbeddedIndicator[] {
    const contributions = wordVec.idx
      .map((j, k) => ({ score: wordVec.val[k] * this.word.coef[j], j }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score || b.j - a.j);
    const out: EmbeddedIndicator[] = [];
    for (const { score, j } of contributions) {
      const term = this.word.terms[j];
      if (PLACEHOLDERS.some((p) => term.includes(p)) || Array.from(term).length < 3) continue;
      const words = term.split(' ');
      if (words.every((w) => STOPWORDS.has(w)) || (words.length === 1 && Array.from(term).length < 4)) continue;
      out.push({
        label: `AI signal: "${term}"`,
        severity: score > 0.35 ? 'high' : score > 0.15 ? 'medium' : 'low',
        explanation: `The trained model associates "${term}" strongly with phishing emails it learned from.`
      });
      if (out.length === 4) break;
    }
    return out;
  }

  predict(subject: string, body: string, sender: string): EmbeddedPrediction {
    const combined = `Subject: ${subject}\nFrom: ${sender}\n\n${body}`;
    const { prob, wordVec } = this.probabilityOfNormalized(normalize(sliceCodePoints(combined, 20000)));

    const lower = combined.toLowerCase();
    let ruleRaw = 0;
    let indicators: EmbeddedIndicator[] = [];
    for (const rule of RULES) {
      if (rule.pattern.test(lower)) {
        ruleRaw += rule.weight;
        indicators.push({ label: rule.label, severity: rule.severity, explanation: rule.explanation });
      }
    }
    ruleRaw = Math.min(ruleRaw, 95);

    let risk = pyRound(0.7 * prob * 100 + 0.3 * ruleRaw);
    if (prob >= 0.9) risk = Math.max(risk, 75);
    if (ruleRaw >= 70) risk = Math.max(risk, 70);
    risk = Math.max(0, Math.min(100, risk));

    const prediction = risk >= 50 ? 'phishing' : 'legitimate';
    let confidence: number;
    if (prediction === 'phishing') {
      confidence = Math.max(prob, risk / 100);
      indicators = indicators.concat(this.aiSignals(wordVec));
    } else {
      confidence = Math.max(1 - prob, 1 - risk / 100);
    }

    return {
      prediction,
      confidence: Math.round(Math.min(0.99, Math.max(0.5, confidence)) * 1000) / 1000,
      risk_score: risk,
      indicators,
      model_version: this.version
    };
  }
}

/* ------------------------------ Lazy singleton ------------------------------- */

const MODEL_FILE = 'phishguard-model.json.gz';
let instance: EmbeddedHybridModel | null = null;

function locateModel(): string {
  const candidates = [
    process.env.EMBEDDED_MODEL_PATH,
    path.join(__dirname, '..', '..', 'model', MODEL_FILE), // backend/src/ai -> backend/model (and dist/ai)
    path.join(process.cwd(), 'model', MODEL_FILE), // cwd = backend/
    path.join(process.cwd(), 'backend', 'model', MODEL_FILE) // cwd = repo root (Vercel)
  ].filter((p): p is string => !!p);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error(`Embedded model not found. Looked in: ${candidates.join(', ')}`);
  return found;
}

export function getEmbeddedModel(): EmbeddedHybridModel {
  if (!instance) {
    const payload = JSON.parse(gunzipSync(readFileSync(locateModel())).toString('utf8')) as ModelPayload;
    instance = new EmbeddedHybridModel(payload);
  }
  return instance;
}

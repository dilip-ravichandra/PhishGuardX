import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, Trash2, User, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearAssistantHistory,
  sendAssistantMessage,
  useAssistantHistory,
  type AssistantMessage
} from '../../features/platform/api';
import { Card } from '../../components/ui/Card';
import { RiskBadge } from '../../components/ui/RiskBadge';
import { MiniMarkdown } from '../../components/shared/MiniMarkdown';
import { extractErrorMessage } from '../../utils/error-message';

const STARTERS = [
  'How do I spot a phishing email?',
  'Check paypa1-security.com',
  'Show my stats',
  'What should I do if I clicked a link?',
  'Explain SPF, DKIM and DMARC',
  'What is CEO fraud?'
];

function CardBadge({ card }: { card: NonNullable<AssistantMessage['meta']>['card'] }) {
  if (!card) return null;
  const data = card.data as { verdict?: string; riskScore?: number; score?: number; host?: string };
  if (card.type === 'stats') return null;
  return (
    <div className="mt-2 flex items-center gap-2">
      {data.verdict && <RiskBadge verdict={data.verdict} />}
      <span className="text-xs text-slate-500">
        {card.type === 'email' ? `Risk ${data.riskScore}/100` : `${data.host} · threat score ${data.score}`}
      </span>
    </div>
  );
}

export function AiAssistantPage() {
  const history = useAssistantHistory();
  const qc = useQueryClient();
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [params, setParams] = useSearchParams();
  const endRef = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);

  useEffect(() => {
    if (history.data) setMessages(history.data);
  }, [history.data]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || thinking) return;
    setInput('');
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: 'user', content: message }]);
    setThinking(true);
    try {
      const res = await sendAssistantMessage(message);
      setMessages((m) => [...m, { id: res.id, role: 'assistant', content: res.reply, meta: { suggestions: res.suggestions, card: res.card ?? null } }]);
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'The assistant could not answer');
      setMessages((m) => [...m, { id: `err-${Date.now()}`, role: 'assistant', content: 'Sorry - I could not process that. Please try again.' }]);
    } finally {
      setThinking(false);
    }
  }

  // Questions handed over from the dashboard "Quick Ask" box
  useEffect(() => {
    const q = params.get('q');
    if (q && !autoSent.current && history.isSuccess) {
      autoSent.current = true;
      setParams({}, { replace: true });
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, history.isSuccess]);

  async function clear() {
    await clearAssistantHistory();
    setMessages([]);
    qc.invalidateQueries({ queryKey: ['assistant-history'] });
    toast.success('Conversation cleared');
  }

  const lastSuggestions = [...messages].reverse().find((m) => m.role === 'assistant')?.meta?.suggestions ?? STARTERS.slice(0, 4);

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-100">AI Assistant</h1>
          <p className="text-sm text-slate-500">Paste an email, ask about a link or domain, or ask any email-security question.</p>
        </div>
        {messages.length > 0 && (
          <button type="button" onClick={clear} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-slate-400 transition hover:border-red-500/40 hover:text-red-400">
            <Trash2 size={13} /> Clear chat
          </button>
        )}
      </div>

      <Card className="flex min-h-0 flex-1 flex-col !p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 && !thinking && (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 3, repeat: Infinity }} className="rounded-2xl bg-brand/15 p-4 text-brand">
                <Sparkles size={28} />
              </motion.div>
              <div>
                <p className="font-display text-lg font-semibold text-slate-100">How can I help you stay safe today?</p>
                <p className="text-sm text-slate-500">I use the trained detection model and live threat intelligence behind the scenes.</p>
              </div>
              <div className="grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="rounded-lg border border-border bg-surface px-3 py-2 text-left text-sm text-slate-300 transition hover:border-brand/50 hover:text-slate-100">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${m.role === 'user' ? 'bg-slate-700 text-slate-200' : 'bg-brand/20 text-brand'}`}>
                  {m.role === 'user' ? <User size={15} /> : <Bot size={15} />}
                </div>
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${m.role === 'user' ? 'rounded-tr-sm bg-emerald-600/20 text-slate-100' : 'rounded-tl-sm border border-border bg-surface'}`}>
                  {m.role === 'user' ? <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p> : <MiniMarkdown text={m.content} />}
                  {m.role === 'assistant' && <CardBadge card={m.meta?.card} />}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {thinking && (
            <div className="flex gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand/20 text-brand"><Bot size={15} /></div>
              <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3">
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-brand" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />
                ))}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-border p-3">
          {messages.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {lastSuggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={thinking} className="rounded-full border border-border px-2.5 py-1 text-xs text-slate-400 transition hover:border-brand/50 hover:text-brand disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={Math.min(6, Math.max(1, input.split('\n').length))}
              placeholder="Ask a question, paste an email, or type a link to check... (Shift+Enter for a new line)"
              className="flex-1 resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-brand/60"
            />
            <button type="submit" disabled={thinking || !input.trim()} className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 text-white transition hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-40">
              <Send size={16} />
            </button>
          </form>
        </div>
      </Card>
    </div>
  );
}

import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlaskConical, ShieldAlert, ShieldCheck, Trophy, RotateCcw, CheckCircle2, XCircle, Mail, Loader2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import toast from 'react-hot-toast';
import { fetchQuiz, useSubmitQuiz, useTrainingStats, type QuizItem, type QuizResult } from '../../features/platform/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { extractErrorMessage } from '../../utils/error-message';

type Phase = 'intro' | 'quiz' | 'results';
type Answer = 'phishing' | 'legitimate';

const CATEGORY_LABELS: Record<string, string> = {
  'credential-theft': 'Credential theft',
  'invoice-fraud': 'Invoice fraud',
  'ceo-fraud': 'CEO fraud',
  'delivery-scam': 'Delivery scams',
  'prize-scam': 'Prize scams',
  'malicious-attachment': 'Attachments',
  legitimate: 'Spotting safe mail'
};

const tooltipStyle = { background: '#121613', border: '1px solid #1f2622', borderRadius: 8, fontSize: 12 };

export function PhishingSimulatorPage() {
  const stats = useTrainingStats();
  const submit = useSubmitQuiz();
  const [phase, setPhase] = useState<Phase>('intro');
  const [items, setItems] = useState<QuizItem[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [starting, setStarting] = useState(false);
  const startedAt = useRef(0);

  async function start() {
    setStarting(true);
    try {
      const quiz = await fetchQuiz(8);
      setItems(quiz.items);
      setAnswers({});
      setIndex(0);
      setResult(null);
      startedAt.current = Date.now();
      setPhase('quiz');
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not start the quiz');
    } finally {
      setStarting(false);
    }
  }

  async function answer(choice: Answer) {
    const item = items[index];
    const next = { ...answers, [item.id]: choice };
    setAnswers(next);
    if (index < items.length - 1) {
      setIndex(index + 1);
      return;
    }
    try {
      const res = await submit.mutateAsync({
        answers: items.map((i) => ({ id: i.id, answer: next[i.id] })),
        durationSeconds: Math.round((Date.now() - startedAt.current) / 1000)
      });
      setResult(res);
      setPhase('results');
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not submit answers');
    }
  }

  const s = stats.data;
  const current = items[index];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-slate-100">Phishing Simulator</h1>
        <p className="text-sm text-slate-500">Awareness training: decide whether each realistic sample email is phishing or safe, then learn the red flags.</p>
      </div>

      <AnimatePresence mode="wait">
        {phase === 'intro' && (
          <motion.div key="intro" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <Card className="flex flex-col items-center justify-center gap-2 text-center md:col-span-1">
                <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 2.5, repeat: Infinity, repeatDelay: 2 }} className="rounded-2xl bg-brand/15 p-3 text-brand">
                  <Trophy size={26} />
                </motion.div>
                <p className="font-display text-lg font-semibold text-slate-100">{s?.level ?? 'Rookie'}</p>
                <p className="text-xs text-slate-500">Current level</p>
              </Card>
              {[
                { label: 'Quizzes taken', value: s?.attempts ?? 0 },
                { label: 'Average score', value: `${s?.average ?? 0}%` },
                { label: 'Best score', value: `${s?.best ?? 0}%` }
              ].map((k) => (
                <Card key={k.label} className="flex flex-col justify-center">
                  <p className="font-display text-2xl font-semibold text-slate-100">{k.value}</p>
                  <p className="text-xs text-slate-500">{k.label}</p>
                </Card>
              ))}
            </div>

            <Card className="flex flex-col items-center gap-4 py-8 text-center">
              <FlaskConical size={32} className="text-brand" />
              <div>
                <p className="font-display text-lg font-semibold text-slate-100">8 emails · about 3 minutes</p>
                <p className="max-w-md text-sm text-slate-400">A mix of phishing and genuine emails from fictional companies. Read each one carefully - look at the sender, the request and the links.</p>
              </div>
              <Button onClick={start} isLoading={starting} className="px-6">Start training</Button>
            </Card>

            {s && s.attempts > 0 && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <h2 className="mb-2 text-sm font-medium text-slate-300">Score history</h2>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={s.history.map((h, i) => ({ n: `#${i + 1}`, score: h.score }))} margin={{ left: -20, right: 8, top: 8 }}>
                      <CartesianGrid vertical={false} stroke="#1f2622" />
                      <XAxis dataKey="n" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line type="monotone" dataKey="score" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 3, fill: '#22c55e' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </Card>
                <Card>
                  <h2 className="mb-2 text-sm font-medium text-slate-300">Accuracy by category</h2>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={s.categories.map((c) => ({ ...c, name: CATEGORY_LABELS[c.category] ?? c.category }))} layout="vertical" margin={{ left: 30, right: 12 }}>
                      <CartesianGrid horizontal={false} stroke="#1f2622" />
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                      <Bar dataKey="accuracy" fill="#22c55e" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </div>
            )}
          </motion.div>
        )}

        {phase === 'quiz' && current && (
          <motion.div key="quiz" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
                <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${((index + 1) / items.length) * 100}%` }} transition={{ duration: 0.3 }} />
              </div>
              <span className="text-xs tabular-nums text-slate-500">{index + 1} / {items.length}</span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={current.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
                <Card className="!p-0">
                  <div className="border-b border-border px-5 py-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-2 text-xs text-slate-500"><Mail size={13} /> Inbox</span>
                      <span className="rounded-full bg-surface-hover px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">{current.difficulty}</span>
                    </div>
                    <p className="font-display text-lg font-semibold text-slate-100">{current.subject}</p>
                    <p className="mt-1 break-all text-sm text-slate-400">From: <span className="text-slate-300">{current.from}</span></p>
                  </div>
                  <pre className="whitespace-pre-wrap break-words px-5 py-5 font-sans text-sm leading-relaxed text-slate-300">{current.body}</pre>
                </Card>
              </motion.div>
            </AnimatePresence>

            <div className="grid grid-cols-2 gap-3">
              <button type="button" disabled={submit.isPending} onClick={() => answer('phishing')} className="flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 py-4 font-medium text-red-300 transition hover:bg-red-500/20 disabled:opacity-50">
                <ShieldAlert size={18} /> Phishing
              </button>
              <button type="button" disabled={submit.isPending} onClick={() => answer('legitimate')} className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-4 font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50">
                {submit.isPending ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />} Safe
              </button>
            </div>
          </motion.div>
        )}

        {phase === 'results' && result && (
          <motion.div key="results" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
            <Card className="flex flex-col items-center gap-3 py-6 text-center sm:flex-row sm:justify-center sm:gap-8 sm:text-left">
              <ScoreRing value={result.scorePercent} size={130} />
              <div>
                <p className="font-display text-2xl font-semibold text-slate-100">{result.correct} of {result.total} correct</p>
                <p className="text-sm text-slate-400">
                  {result.scorePercent >= 90 ? 'Outstanding - you are a phish hunter.' : result.scorePercent >= 70 ? 'Solid instincts. Review the ones you missed below.' : 'Keep practising - the red flags below are what to look for.'}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button onClick={start} isLoading={starting} className="flex items-center gap-1.5"><RotateCcw size={14} /> Try again</Button>
                  <button type="button" onClick={() => setPhase('intro')} className="rounded-md border border-border px-4 py-2 text-sm text-slate-300 hover:border-slate-600">View progress</button>
                </div>
              </div>
            </Card>

            {result.results.map((r, i) => (
              <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card className={r.correct ? '' : '!border-red-500/30'}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      {r.correct ? <CheckCircle2 size={18} className="mt-0.5 text-brand" /> : <XCircle size={18} className="mt-0.5 text-red-400" />}
                      <div>
                        <p className="font-medium text-slate-100">{r.subject}</p>
                        <p className="text-xs text-slate-500">
                          You said <b>{r.answer === 'phishing' ? 'Phishing' : 'Safe'}</b> · Answer: <b className={r.correctAnswer === 'phishing' ? 'text-red-400' : 'text-brand'}>{r.correctAnswer === 'phishing' ? 'Phishing' : 'Safe'}</b>
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-surface-hover px-2 py-0.5 text-[10px] text-slate-500">{CATEGORY_LABELS[r.category] ?? r.category}</span>
                  </div>
                  <ul className="mt-3 ml-7 list-disc space-y-1 text-sm text-slate-300 marker:text-slate-600">
                    {r.signals.map((sig) => <li key={sig}>{sig}</li>)}
                  </ul>
                  <p className="mt-2 ml-7 text-xs text-slate-400">{r.explanation}</p>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

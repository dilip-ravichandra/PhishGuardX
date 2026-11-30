/**
 * Shared decorative backdrop for full-bleed screens (landing + auth pages):
 * a dark base, a faint animated grid, and three soft "aurora" blobs drifting
 * via Tailwind keyframes (see tailwind.config.ts: blob / blob-slow / float).
 * Pure CSS animation - no JS cost, safe to mount behind interactive forms.
 */
export function AnimatedBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-surface">
      <div className="bg-grid absolute inset-0 opacity-50" />
      <div className="absolute -left-32 -top-32 h-96 w-96 animate-blob rounded-full bg-emerald-600/20 blur-3xl" />
      <div className="absolute -right-24 top-1/3 h-[28rem] w-[28rem] animate-blob-slow rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="absolute bottom-[-10rem] left-1/3 h-96 w-96 animate-blob rounded-full bg-emerald-500/10 blur-3xl [animation-delay:3s]" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-surface" />
    </div>
  );
}

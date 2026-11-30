import { Fragment, type ReactNode } from 'react';

/**
 * Tiny, safe markdown renderer for assistant replies: **bold**, _italic_,
 * `code`, "- " bullets, "1. " numbered lists and paragraphs. Builds React
 * elements only (never innerHTML), so message text can't inject markup.
 */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) parts.push(<strong key={key++} className="font-semibold text-slate-100">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) parts.push(<code key={key++} className="rounded bg-surface-hover px-1 py-0.5 font-mono text-[12px] text-emerald-300">{tok.slice(1, -1)}</code>);
    else parts.push(<em key={key++} className="text-slate-300">{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function MiniMarkdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed text-slate-300">
      {blocks.map((block, bi) => {
        const lines = block.split('\n');
        const bullets = lines.every((l) => /^\s*-\s+/.test(l));
        const numbered = lines.every((l) => /^\s*\d+\.\s+/.test(l));
        if (bullets) {
          return (
            <ul key={bi} className="ml-4 list-disc space-y-1 marker:text-brand">
              {lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*-\s+/, ''))}</li>)}
            </ul>
          );
        }
        if (numbered) {
          return (
            <ol key={bi} className="ml-4 list-decimal space-y-1 marker:text-brand">
              {lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*\d+\.\s+/, ''))}</li>)}
            </ol>
          );
        }
        return (
          <p key={bi}>
            {lines.map((l, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                {/^\s*-\s+/.test(l) ? <>• {inline(l.replace(/^\s*-\s+/, ''))}</> : inline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

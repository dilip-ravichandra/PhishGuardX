import type { HTMLAttributes } from 'react';

export function Card({ className = '', children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-xl border border-border bg-surface-raised p-4 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

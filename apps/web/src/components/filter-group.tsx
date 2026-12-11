import Link from 'next/link';
import { cn } from '@/lib/utils';

/** Opciones excluyentes de un filtro que vive en la URL. Al cambiarlo se vuelve a la pagina 1. */
export function FilterGroup({
  path,
  label,
  options,
  active,
  param,
  params,
}: {
  /** Pagina a la que pertenece el filtro. */
  path: string;
  label: string;
  options: Array<{ key: string; label: string }>;
  active: string;
  param: string;
  params: Record<string, string | undefined>;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="shrink-0 text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-muted/70">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        {options.map((option) => {
          const next = new URLSearchParams(
            Object.entries(params).filter(([key, value]) => Boolean(value) && key !== 'pagina') as [
              string,
              string,
            ][],
          );
          if (option.key) {
            next.set(param, option.key);
          } else {
            next.delete(param);
          }

          const isActive = active === option.key;

          return (
            <Link
              key={option.key || 'all'}
              href={`${path}${next.size ? `?${next}` : ''}`}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs transition-colors',
                isActive
                  ? 'bg-accent/16 font-medium text-accent-dim'
                  : 'text-muted hover:bg-overlay hover:text-ink',
              )}
            >
              {option.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

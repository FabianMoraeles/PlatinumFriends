'use client';

import { useState, type KeyboardEvent } from 'react';
import { cn, formatNumber } from '@/lib/utils';

export interface Column {
  /** Etiqueta del eje. Vacia si en ese hueco no toca escribir nada. */
  tick: string;
  /** Version corta de `tick` para pantallas estrechas. */
  shortTick?: string;
  /** Nombre completo, para el detalle y la tabla. */
  label: string;
  value: number;
  /** Segunda linea del detalle. */
  note?: string;
}

/**
 * Columnas de una sola serie. El detalle sale al pasar el raton, al tocar o con
 * las flechas del teclado, y los mismos datos estan debajo en una tabla.
 */
export function ColumnChart({
  title,
  unit,
  columns,
  height = 180,
}: {
  title: string;
  /** Que se cuenta, en plural: "logros". */
  unit: string;
  columns: Column[];
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);

  const highest = Math.max(...columns.map((column) => column.value), 0);
  const ticks = axisTicks(highest);
  const top = ticks[ticks.length - 1];
  const peak = columns.findIndex((column) => column.value === highest);
  const shown = active === null ? undefined : columns[active];

  function move(event: KeyboardEvent) {
    if (event.key === 'Escape') setActive(null);
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((index) =>
      index === null ? 0 : Math.max(0, Math.min(columns.length - 1, index + step)),
    );
  }

  return (
    <div>
      <div className="flex gap-2 pt-6">
        <div
          aria-hidden
          className="numeric relative w-8 shrink-0 text-[0.6875rem] leading-none text-muted"
          style={{ height }}
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {formatNumber(tick)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div
            role="group"
            tabIndex={0}
            aria-label={`${title}. Usa las flechas para recorrer los datos.`}
            className="relative rounded-sm"
            style={{ height }}
            onKeyDown={move}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
          >
            {ticks.map((tick) => (
              <div
                key={tick}
                aria-hidden
                className="absolute inset-x-0 border-t border-line"
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}

            <div className="absolute inset-0 flex">
              {columns.map((column, index) => (
                <div
                  key={column.label}
                  className="relative flex h-full min-w-0 flex-1 items-end justify-center px-px"
                  onPointerEnter={() => setActive(index)}
                  onPointerDown={() => setActive(index)}
                >
                  <div
                    className={cn(
                      'w-full max-w-6 rounded-t-[4px] transition-colors',
                      index === active ? 'bg-accent-hover' : 'bg-accent',
                    )}
                    style={{
                      height: `${(column.value / top) * 100}%`,
                      minHeight: column.value > 0 ? 2 : 0,
                    }}
                  />
                  {index === peak && active === null && highest > 0 && (
                    <span
                      className="numeric pointer-events-none absolute text-xs font-medium text-ink"
                      style={{ bottom: `calc(${(column.value / top) * 100}% + 4px)` }}
                    >
                      {formatNumber(column.value)}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {shown && active !== null && (
              <div
                role="status"
                className="pointer-events-none absolute -top-5 z-10 w-max max-w-48 rounded-field border border-line-strong bg-overlay px-2.5 py-1.5 text-xs shadow-card"
                style={tooltipSide(active, columns.length)}
              >
                <p className="font-semibold text-ink-strong">
                  {formatNumber(shown.value)} {unit}
                </p>
                <p className="text-soft">{shown.label}</p>
                {shown.note && <p className="text-soft">{shown.note}</p>}
              </div>
            )}
          </div>

          <div aria-hidden className="numeric flex pt-2 text-[0.6875rem] leading-none text-muted">
            {columns.map((column) => (
              <span
                key={column.label}
                className="flex min-w-0 flex-1 justify-center whitespace-nowrap"
              >
                <span className={cn(column.shortTick !== undefined && 'hidden sm:inline')}>
                  {column.tick}
                </span>
                {column.shortTick !== undefined && (
                  <span className="sm:hidden">{column.shortTick}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-4 text-xs text-muted">
        <summary className="w-fit cursor-pointer select-none hover:text-ink">Ver en tabla</summary>
        <div className="mt-2 max-h-56 overflow-y-auto">
          <table className="w-full">
            <caption className="sr-only">{title}</caption>
            <tbody>
              {columns.map((column) => (
                <tr key={column.label} className="border-t border-line">
                  <th scope="row" className="py-1 text-left font-normal">
                    {column.label}
                  </th>
                  <td className="numeric py-1 pr-2 text-right text-ink">
                    {formatNumber(column.value)} {unit}
                    {column.note && <span className="text-muted">, {column.note}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Cero, la mitad y un tope redondo igual o mayor que el valor mas alto. */
function axisTicks(highest: number): number[] {
  if (highest <= 1) return [0, 1];
  const magnitude = 10 ** Math.floor(Math.log10(highest));
  // Solo topes pares, para que la marca del medio sea un numero entero.
  const top =
    [1, 1.2, 1.6, 2, 3, 4, 6, 8, 10]
      .map((step) => Math.round(step * magnitude))
      .find((step) => step >= highest && step % 2 === 0) ?? highest;
  return [0, top / 2, top];
}

/** Se ancla al lado que quede libre para no salirse de la tarjeta. */
function tooltipSide(index: number, count: number) {
  const center = ((index + 0.5) / count) * 100;
  if (center < 30) return { left: `${(index / count) * 100}%` };
  if (center > 70) return { right: `${100 - ((index + 1) / count) * 100}%` };
  return { left: `${center}%`, transform: 'translateX(-50%)' };
}

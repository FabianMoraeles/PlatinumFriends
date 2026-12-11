import type { CSSProperties } from 'react';
import { THEME_KEYS, type ThemeKey } from '@gc/types';

export type { ThemeKey };

interface ThemeDefinition {
  label: string;
  colorScheme: 'dark' | 'light';
  fontVar: string;
  accent: { h: number; s: string; l: string; ink: string };
  canvas: string;
  surface: string;
  raised: string;
  overlay: string;
  line: string;
  lineStrong: string;
  muted: string;
  soft: string;
  ink: string;
  inkStrong: string;
  platinum: string;
  platinumDim: string;
  positive: string;
  caution: string;
  danger: string;
  radiusCard: string;
  radiusField: string;
  headingTracking: string;
  headingTransform: 'none' | 'uppercase';
  halo1: string;
  halo2: string;
}

/**
 * Estilos visuales completos: no solo un color de acento, sino paleta entera,
 * tipografia, esquinas y modo claro/oscuro. Cada uno se traduce a variables
 * CSS en <html> (ver themeStyle) y globals.css hace el resto: ningun
 * componente necesita saber que estilo esta activo.
 */
export const THEMES: Record<ThemeKey, ThemeDefinition> = {
  clasico: {
    label: 'Clasico',
    colorScheme: 'dark',
    fontVar: 'var(--font-inter), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    accent: { h: 252, s: '83%', l: '68%', ink: 'hsl(252 90% 8%)' },
    canvas: 'hsl(240 24% 4%)',
    surface: 'hsl(240 21% 7%)',
    raised: 'hsl(240 18% 10%)',
    overlay: 'hsl(240 16% 13%)',
    line: 'hsl(240 14% 17%)',
    lineStrong: 'hsl(240 13% 27%)',
    muted: 'hsl(240 9% 56%)',
    soft: 'hsl(240 14% 74%)',
    ink: 'hsl(240 24% 93%)',
    inkStrong: 'hsl(0 0% 100%)',
    platinum: 'hsl(222 28% 86%)',
    platinumDim: 'hsl(222 16% 62%)',
    positive: 'hsl(158 64% 62%)',
    caution: 'hsl(38 92% 68%)',
    danger: 'hsl(354 82% 71%)',
    radiusCard: '1rem',
    radiusField: '0.625rem',
    headingTracking: '-0.02em',
    headingTransform: 'none',
    halo1: '0.16',
    halo2: '0.08',
  },
  periodico: {
    label: 'Periodico',
    colorScheme: 'light',
    fontVar: 'var(--font-playfair), Georgia, "Times New Roman", serif',
    accent: { h: 5, s: '72%', l: '42%', ink: 'hsl(42 40% 96%)' },
    canvas: 'hsl(42 32% 93%)',
    surface: 'hsl(42 28% 90%)',
    raised: 'hsl(42 24% 87%)',
    overlay: 'hsl(40 18% 82%)',
    line: 'hsl(30 12% 24%)',
    lineStrong: 'hsl(30 14% 14%)',
    muted: 'hsl(30 8% 38%)',
    soft: 'hsl(30 10% 22%)',
    ink: 'hsl(30 18% 12%)',
    inkStrong: 'hsl(0 0% 4%)',
    platinum: 'hsl(42 40% 45%)',
    platinumDim: 'hsl(42 25% 40%)',
    positive: 'hsl(150 45% 28%)',
    caution: 'hsl(38 75% 36%)',
    danger: 'hsl(355 65% 38%)',
    radiusCard: '0.125rem',
    radiusField: '0.125rem',
    headingTracking: '0em',
    headingTransform: 'uppercase',
    halo1: '0.06',
    halo2: '0.03',
  },
  retro: {
    label: 'Retro',
    colorScheme: 'dark',
    fontVar: 'var(--font-vt323), "Courier New", monospace',
    accent: { h: 325, s: '90%', l: '62%', ink: 'hsl(325 90% 8%)' },
    canvas: 'hsl(260 45% 6%)',
    surface: 'hsl(262 40% 10%)',
    raised: 'hsl(262 35% 14%)',
    overlay: 'hsl(262 30% 18%)',
    line: 'hsl(262 25% 26%)',
    lineStrong: 'hsl(262 30% 38%)',
    muted: 'hsl(260 20% 62%)',
    soft: 'hsl(260 25% 80%)',
    ink: 'hsl(280 60% 92%)',
    inkStrong: 'hsl(0 0% 100%)',
    platinum: 'hsl(190 90% 70%)',
    platinumDim: 'hsl(190 60% 50%)',
    positive: 'hsl(150 80% 55%)',
    caution: 'hsl(45 95% 60%)',
    danger: 'hsl(335 90% 62%)',
    radiusCard: '0.25rem',
    radiusField: '0.25rem',
    headingTracking: '0.03em',
    headingTransform: 'uppercase',
    halo1: '0.24',
    halo2: '0.16',
  },
  naturaleza: {
    label: 'Naturaleza',
    colorScheme: 'light',
    fontVar: 'var(--font-quicksand), ui-sans-serif, system-ui, sans-serif',
    accent: { h: 130, s: '45%', l: '38%', ink: 'hsl(90 40% 96%)' },
    canvas: 'hsl(90 28% 94%)',
    surface: 'hsl(95 24% 90%)',
    raised: 'hsl(95 20% 86%)',
    overlay: 'hsl(95 16% 81%)',
    line: 'hsl(100 15% 62%)',
    lineStrong: 'hsl(100 18% 45%)',
    muted: 'hsl(110 12% 42%)',
    soft: 'hsl(110 16% 28%)',
    ink: 'hsl(120 25% 14%)',
    inkStrong: 'hsl(120 30% 8%)',
    platinum: 'hsl(45 35% 55%)',
    platinumDim: 'hsl(45 25% 45%)',
    positive: 'hsl(140 55% 34%)',
    caution: 'hsl(40 70% 40%)',
    danger: 'hsl(10 60% 40%)',
    radiusCard: '1.25rem',
    radiusField: '1rem',
    headingTracking: '0em',
    headingTransform: 'none',
    halo1: '0.05',
    halo2: '0.03',
  },
  steampunk: {
    label: 'Steampunk',
    colorScheme: 'dark',
    fontVar: 'var(--font-cinzel-decorative), Georgia, serif',
    accent: { h: 32, s: '68%', l: '52%', ink: 'hsl(32 60% 8%)' },
    canvas: 'hsl(30 35% 8%)',
    surface: 'hsl(28 32% 12%)',
    raised: 'hsl(28 28% 16%)',
    overlay: 'hsl(26 24% 20%)',
    line: 'hsl(32 30% 30%)',
    lineStrong: 'hsl(32 35% 42%)',
    muted: 'hsl(32 18% 58%)',
    soft: 'hsl(35 28% 74%)',
    ink: 'hsl(38 35% 88%)',
    inkStrong: 'hsl(42 45% 96%)',
    platinum: 'hsl(40 45% 70%)',
    platinumDim: 'hsl(38 30% 50%)',
    positive: 'hsl(110 35% 45%)',
    caution: 'hsl(35 80% 55%)',
    danger: 'hsl(10 65% 48%)',
    radiusCard: '0.375rem',
    radiusField: '0.25rem',
    headingTracking: '0.02em',
    headingTransform: 'none',
    halo1: '0.14',
    halo2: '0.08',
  },
  'cyberpunk-2077': {
    label: 'Cyberpunk 2077',
    colorScheme: 'dark',
    fontVar: 'var(--font-orbitron), ui-sans-serif, system-ui, sans-serif',
    accent: { h: 54, s: '100%', l: '55%', ink: 'hsl(0 0% 4%)' },
    canvas: 'hsl(0 0% 4%)',
    surface: 'hsl(0 0% 7%)',
    raised: 'hsl(240 8% 11%)',
    overlay: 'hsl(240 10% 15%)',
    line: 'hsl(45 30% 22%)',
    lineStrong: 'hsl(48 60% 35%)',
    muted: 'hsl(220 10% 55%)',
    soft: 'hsl(50 40% 75%)',
    ink: 'hsl(50 20% 92%)',
    inkStrong: 'hsl(54 100% 60%)',
    platinum: 'hsl(190 90% 60%)',
    platinumDim: 'hsl(190 60% 42%)',
    positive: 'hsl(150 80% 50%)',
    caution: 'hsl(54 100% 55%)',
    danger: 'hsl(330 90% 58%)',
    radiusCard: '0.125rem',
    radiusField: '0.125rem',
    headingTracking: '0.04em',
    headingTransform: 'uppercase',
    halo1: '0.22',
    halo2: '0.16',
  },
  'dark-souls': {
    label: 'Dark Souls',
    colorScheme: 'dark',
    fontVar: 'var(--font-cormorant), Georgia, serif',
    accent: { h: 38, s: '55%', l: '48%', ink: 'hsl(38 30% 6%)' },
    canvas: 'hsl(30 8% 5%)',
    surface: 'hsl(30 6% 8%)',
    raised: 'hsl(30 5% 11%)',
    overlay: 'hsl(30 5% 14%)',
    line: 'hsl(35 8% 22%)',
    lineStrong: 'hsl(35 10% 32%)',
    muted: 'hsl(35 6% 48%)',
    soft: 'hsl(38 10% 66%)',
    ink: 'hsl(40 12% 82%)',
    inkStrong: 'hsl(42 20% 92%)',
    platinum: 'hsl(45 30% 62%)',
    platinumDim: 'hsl(45 18% 45%)',
    positive: 'hsl(90 20% 40%)',
    caution: 'hsl(40 45% 45%)',
    danger: 'hsl(5 55% 38%)',
    radiusCard: '0.1875rem',
    radiusField: '0.125rem',
    headingTracking: '0.01em',
    headingTransform: 'none',
    halo1: '0.1',
    halo2: '0.05',
  },
};

export const DEFAULT_THEME: ThemeKey = 'clasico';

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === 'string' && (THEME_KEYS as readonly string[]).includes(value);
}

/**
 * Variables CSS que colorean, tipografian y dan forma a toda la aplicacion.
 * Se aplican como estilo inline en <html>, asi que el estilo correcto llega
 * ya en el HTML del servidor y no hay parpadeo al cargar.
 */
export function themeStyle(theme: ThemeKey = DEFAULT_THEME): CSSProperties {
  const t = THEMES[isThemeKey(theme) ? theme : DEFAULT_THEME];

  return {
    colorScheme: t.colorScheme,
    '--gc-accent-h': String(t.accent.h),
    '--gc-accent-s': t.accent.s,
    '--gc-accent-l': t.accent.l,
    '--gc-accent-ink': t.accent.ink,
    '--gc-canvas': t.canvas,
    '--gc-surface': t.surface,
    '--gc-raised': t.raised,
    '--gc-overlay': t.overlay,
    '--gc-line': t.line,
    '--gc-line-strong': t.lineStrong,
    '--gc-muted': t.muted,
    '--gc-soft': t.soft,
    '--gc-ink': t.ink,
    '--gc-ink-strong': t.inkStrong,
    '--gc-platinum': t.platinum,
    '--gc-platinum-dim': t.platinumDim,
    '--gc-positive': t.positive,
    '--gc-caution': t.caution,
    '--gc-danger': t.danger,
    '--gc-font-sans': t.fontVar,
    '--gc-radius-card': t.radiusCard,
    '--gc-radius-field': t.radiusField,
    '--gc-heading-tracking': t.headingTracking,
    '--gc-heading-transform': t.headingTransform,
    '--gc-halo-1': t.halo1,
    '--gc-halo-2': t.halo2,
  } as CSSProperties;
}

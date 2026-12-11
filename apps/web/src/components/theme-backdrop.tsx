import type { CSSProperties } from 'react';
import type { ThemeKey } from '@gc/types';

/**
 * Escena de fondo decorativa por estilo. Ilustracion original (SVG/CSS, sin
 * imagenes externas ni assets con copyright) que evoca el ambiente de cada
 * tema: no sustituye a themeStyle() (que sigue coloreando toda la interfaz),
 * solo anade profundidad detras del contenido.
 *
 * Todo vive en las dos franjas laterales (fuera de la columna central donde
 * esta el contenido, max-w-5xl): nada se dibuja en el centro, para no
 * competir con lo que el usuario esta leyendo.
 */
export function ThemeBackdrop({ theme }: { theme: ThemeKey }) {
  if (theme === 'dark-souls') return <DarkSoulsBackdrop />;
  if (theme === 'cyberpunk-2077') return <CyberpunkBackdrop />;
  if (theme === 'naturaleza') return <NaturalezaBackdrop />;
  return null;
}

const layer = 'pointer-events-none fixed inset-0 -z-10 overflow-hidden';
/** Ancho de cada franja lateral: fuera de esto no se dibuja nada. */
const SIDE_W = '23vw';

// ---------------------------------------------------------------------------
// Dark Souls: dos arcos de piedra en los bordes, niebla baja, una hoguera
// (espada clavada + llama con brasas) a la izquierda y una antorcha de pared
// a la derecha.
// ---------------------------------------------------------------------------

const EMBERS = [
  { x: '-20px', drift: '10px', duration: 4.2, delay: 0 },
  { x: '-4px', drift: '-6px', duration: 3.6, delay: 0.6 },
  { x: '10px', drift: '12px', duration: 4.8, delay: 1.1 },
  { x: '22px', drift: '-5px', duration: 3.2, delay: 1.7 },
  { x: '-12px', drift: '7px', duration: 4.4, delay: 2.2 },
  { x: '6px', drift: '-11px', duration: 3.9, delay: 0.3 },
];

function DarkSoulsBackdrop() {
  return (
    <div aria-hidden="true" className={layer}>
      {/* Niebla, una nube por lado. */}
      <div
        className="absolute bottom-0 left-0 h-[34vh] opacity-40 blur-2xl"
        style={{
          width: SIDE_W,
          background: 'radial-gradient(80% 100% at 20% 100%, hsl(35 15% 35% / 0.5), transparent 70%)',
          animation: 'gc-fog-drift 22s ease-in-out infinite alternate',
        }}
      />
      <div
        className="absolute bottom-0 right-0 h-[30vh] opacity-30 blur-3xl"
        style={{
          width: SIDE_W,
          background: 'radial-gradient(80% 100% at 80% 100%, hsl(30 10% 25% / 0.5), transparent 70%)',
          animation: 'gc-fog-drift 30s ease-in-out infinite alternate-reverse',
        }}
      />

      {/* Arcos de piedra en los bordes. */}
      <svg className="absolute left-0 top-0 h-full opacity-70" style={{ width: SIDE_W }} viewBox="0 0 200 800" preserveAspectRatio="none" fill="none">
        <path d="M0 800 V200 Q0 40 160 0 Q200 10 200 60 V800 Z" fill="hsl(30 12% 6% / 0.85)" />
      </svg>
      <svg className="absolute right-0 top-0 h-full opacity-70" style={{ width: SIDE_W }} viewBox="0 0 200 800" preserveAspectRatio="none" fill="none">
        <path d="M200 800 V200 Q200 40 40 0 Q0 10 0 60 V800 Z" fill="hsl(30 12% 6% / 0.85)" />
      </svg>

      {/* Hoguera, abajo a la izquierda. */}
      <div className="absolute bottom-0 left-[4vw] h-[26vh] w-[26vh] opacity-90" style={{ background: 'radial-gradient(circle at 50% 85%, hsl(32 90% 55% / 0.5), transparent 65%)', filter: 'blur(8px)' }} />
      <svg className="absolute bottom-0 left-[8vw] h-[15vh] w-[8vh]" viewBox="0 0 60 120" fill="none">
        <path d="M30 8 L34 74 L26 74 Z" fill="hsl(220 8% 58%)" />
        <rect x="17" y="74" width="26" height="6" rx="1.5" fill="hsl(35 30% 32%)" />
        <rect x="27" y="80" width="6" height="22" fill="hsl(30 20% 20%)" />
      </svg>
      <svg
        className="absolute bottom-[9vh] left-[7.3vw] h-[13vh] w-[10vh]"
        viewBox="0 0 60 100"
        fill="none"
        style={{ animation: 'gc-flicker 2.4s ease-in-out infinite', transformOrigin: 'bottom' }}
      >
        <path d="M30 100 C10 70 15 40 30 0 C45 40 50 70 30 100 Z" fill="hsl(28 95% 55%)" />
      </svg>
      <svg
        className="absolute bottom-[10vh] left-[8vw] h-[8vh] w-[6vh]"
        viewBox="0 0 60 100"
        fill="none"
        style={{ animation: 'gc-flicker 1.8s ease-in-out infinite reverse', transformOrigin: 'bottom' }}
      >
        <path d="M30 100 C16 76 20 50 30 15 C40 50 44 76 30 100 Z" fill="hsl(50 100% 65%)" />
      </svg>
      {EMBERS.map((ember, index) => (
        <span
          key={index}
          className="absolute bottom-[15vh] left-[8.6vw] h-1 w-1 rounded-full"
          style={
            {
              marginLeft: ember.x,
              backgroundColor: 'hsl(40 100% 65%)',
              boxShadow: '0 0 4px 1px hsl(40 100% 65% / 0.8)',
              '--drift': ember.drift,
              animation: `gc-ember-rise ${ember.duration}s ease-in ${ember.delay}s infinite`,
            } as CSSProperties
          }
        />
      ))}

      {/* Antorcha de pared, abajo a la derecha (mas discreta, sin espada). */}
      <div className="absolute bottom-0 right-[4vw] h-[18vh] w-[18vh] opacity-80" style={{ background: 'radial-gradient(circle at 50% 85%, hsl(32 90% 55% / 0.4), transparent 65%)', filter: 'blur(6px)' }} />
      <svg
        className="absolute bottom-[3vh] right-[7vw] h-[9vh] w-[6vh]"
        viewBox="0 0 60 100"
        fill="none"
        style={{ animation: 'gc-flicker 2.1s ease-in-out infinite', transformOrigin: 'bottom' }}
      >
        <path d="M30 100 C16 78 20 52 30 18 C40 52 44 78 30 100 Z" fill="hsl(30 95% 52%)" />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cyberpunk 2077: skyline con ventanas de neon y suelo de rejilla en cada
// franja lateral, con franjas de luz de neon cortas cerca de los bordes.
// ---------------------------------------------------------------------------

const LEFT_BUILDINGS = [
  { x: 0, w: 40, h: 140 },
  { x: 45, w: 30, h: 190 },
  { x: 80, w: 40, h: 110 },
  { x: 125, w: 45, h: 220 },
  { x: 175, w: 35, h: 160 },
  { x: 215, w: 40, h: 260 },
  { x: 260, w: 30, h: 130 },
];

const RIGHT_BUILDINGS = [
  { x: 10, w: 30, h: 190 },
  { x: 45, w: 45, h: 130 },
  { x: 95, w: 35, h: 240 },
  { x: 135, w: 40, h: 160 },
  { x: 180, w: 30, h: 210 },
  { x: 215, w: 45, h: 150 },
  { x: 265, w: 25, h: 200 },
];

const LEFT_WINDOWS = [
  { x: 10, y: 190, color: 'hsl(54 100% 55% / 0.9)', dur: 3, delay: 0 },
  { x: 55, y: 130, color: 'hsl(190 90% 60% / 0.9)', dur: 4, delay: 0.5 },
  { x: 92, y: 210, color: 'hsl(54 100% 55% / 0.9)', dur: 3.4, delay: 1 },
  { x: 140, y: 100, color: 'hsl(330 90% 58% / 0.9)', dur: 5, delay: 0.2 },
  { x: 190, y: 160, color: 'hsl(190 90% 60% / 0.9)', dur: 3.8, delay: 1.4 },
  { x: 230, y: 60, color: 'hsl(54 100% 55% / 0.9)', dur: 4.4, delay: 0.8 },
];

const RIGHT_WINDOWS = [
  { x: 18, y: 130, color: 'hsl(330 90% 58% / 0.9)', dur: 3.1, delay: 1.9 },
  { x: 60, y: 60, color: 'hsl(190 90% 60% / 0.9)', dur: 4.6, delay: 0.4 },
  { x: 105, y: 190, color: 'hsl(54 100% 55% / 0.9)', dur: 3.3, delay: 1.2 },
  { x: 145, y: 100, color: 'hsl(330 90% 58% / 0.9)', dur: 4.9, delay: 0.6 },
  { x: 190, y: 150, color: 'hsl(190 90% 60% / 0.9)', dur: 3.7, delay: 1.6 },
  { x: 235, y: 90, color: 'hsl(54 100% 55% / 0.9)', dur: 4.2, delay: 0.9 },
];

function CyberpunkBackdrop() {
  return (
    <div aria-hidden="true" className={layer}>
      {/* Suelo de rejilla, uno por lado. */}
      <div
        className="absolute bottom-0 left-0 h-[38vh] opacity-40"
        style={{
          width: SIDE_W,
          backgroundImage:
            'linear-gradient(hsl(190 90% 60% / 0.35) 1px, transparent 1px), linear-gradient(90deg, hsl(190 90% 60% / 0.35) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          transform: 'perspective(300px) rotateX(58deg)',
          transformOrigin: 'bottom',
          maskImage: 'linear-gradient(to top, black, transparent)',
          WebkitMaskImage: 'linear-gradient(to top, black, transparent)',
        }}
      />
      <div
        className="absolute bottom-0 right-0 h-[38vh] opacity-40"
        style={{
          width: SIDE_W,
          backgroundImage:
            'linear-gradient(hsl(190 90% 60% / 0.35) 1px, transparent 1px), linear-gradient(90deg, hsl(190 90% 60% / 0.35) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          transform: 'perspective(300px) rotateX(58deg)',
          transformOrigin: 'bottom',
          maskImage: 'linear-gradient(to top, black, transparent)',
          WebkitMaskImage: 'linear-gradient(to top, black, transparent)',
        }}
      />

      {/* Skyline, uno por lado. */}
      <svg className="absolute bottom-0 left-0 h-[28vh] opacity-90" style={{ width: SIDE_W }} viewBox="0 0 300 300" preserveAspectRatio="none" fill="none">
        {LEFT_BUILDINGS.map((b, i) => (
          <rect key={i} x={b.x} y={300 - b.h} width={b.w} height={b.h} fill="hsl(240 15% 6%)" />
        ))}
        {LEFT_WINDOWS.map((w, i) => (
          <rect key={i} x={w.x} y={w.y} width="6" height="10" fill={w.color} style={{ animation: `gc-neon-pulse ${w.dur}s ease-in-out ${w.delay}s infinite` }} />
        ))}
      </svg>
      <svg className="absolute bottom-0 right-0 h-[28vh] opacity-90" style={{ width: SIDE_W }} viewBox="0 0 300 300" preserveAspectRatio="none" fill="none">
        {RIGHT_BUILDINGS.map((b, i) => (
          <rect key={i} x={b.x} y={300 - b.h} width={b.w} height={b.h} fill="hsl(240 15% 6%)" />
        ))}
        {RIGHT_WINDOWS.map((w, i) => (
          <rect key={i} x={w.x} y={w.y} width="6" height="10" fill={w.color} style={{ animation: `gc-neon-pulse ${w.dur}s ease-in-out ${w.delay}s infinite` }} />
        ))}
      </svg>

      {/* Franjas de neon cortas, pegadas a cada borde. */}
      <div
        className="absolute left-[-2vw] top-[12%] h-[2px] w-[20vw] rotate-[14deg] rounded-full"
        style={{
          background: 'linear-gradient(90deg, transparent, hsl(54 100% 55% / 0.8), transparent)',
          filter: 'blur(1px)',
          animation: 'gc-neon-pulse 3.2s ease-in-out infinite',
        }}
      />
      <div
        className="absolute right-[-2vw] top-[24%] h-[2px] w-[18vw] -rotate-[12deg] rounded-full"
        style={{
          background: 'linear-gradient(90deg, transparent, hsl(330 90% 58% / 0.8), transparent)',
          filter: 'blur(1px)',
          animation: 'gc-neon-pulse 4s ease-in-out 0.6s infinite',
        }}
      />

      <div
        className="absolute inset-x-0 top-0 h-24 opacity-10"
        style={{
          background: 'linear-gradient(hsl(190 90% 70% / 0.5), transparent)',
          animation: 'gc-scanline 6s linear infinite',
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Naturaleza: arboles en dos capas de profundidad por franja, rayos de sol y
// luciernagas/motas de "polvo de hada", todo confinado a los bordes.
// ---------------------------------------------------------------------------

function pineTree(x: number, h: number, w: number, baseline: number): string {
  const top = baseline - h;
  return `M${x} ${top} L${x - w / 2} ${baseline} L${x + w / 2} ${baseline} Z`;
}

const LEFT_BACK_TREES = [
  { x: 20, h: 100, w: 55 },
  { x: 90, h: 130, w: 65 },
  { x: 165, h: 105, w: 55 },
  { x: 240, h: 125, w: 70 },
];

const LEFT_FRONT_TREES = [
  { x: 10, h: 170, w: 85 },
  { x: 110, h: 200, w: 100 },
  { x: 230, h: 160, w: 85 },
];

const RIGHT_BACK_TREES = [
  { x: 40, h: 115, w: 60 },
  { x: 115, h: 100, w: 55 },
  { x: 190, h: 135, w: 70 },
  { x: 265, h: 110, w: 55 },
];

const RIGHT_FRONT_TREES = [
  { x: 60, h: 180, w: 95 },
  { x: 170, h: 210, w: 110 },
  { x: 280, h: 165, w: 85 },
];

const LEFT_FIREFLIES = [
  { x: '3%', y: '58%', floatDur: 9, twinkleDur: 3, delay: 0 },
  { x: '10%', y: '42%', floatDur: 11, twinkleDur: 2.6, delay: 0.8 },
  { x: '16%', y: '65%', floatDur: 8, twinkleDur: 3.4, delay: 1.4 },
  { x: '6%', y: '36%', floatDur: 11.5, twinkleDur: 2.5, delay: 2.1 },
  { x: '19%', y: '50%', floatDur: 10, twinkleDur: 2.8, delay: 0.4 },
];

const RIGHT_FIREFLIES = [
  { x: '92%', y: '58%', floatDur: 9.5, twinkleDur: 3.1, delay: 1.9 },
  { x: '85%', y: '40%', floatDur: 12, twinkleDur: 2.4, delay: 0.2 },
  { x: '80%', y: '62%', floatDur: 8.5, twinkleDur: 3.6, delay: 1.1 },
  { x: '95%', y: '46%', floatDur: 10.5, twinkleDur: 2.9, delay: 0.6 },
  { x: '82%', y: '34%', floatDur: 9, twinkleDur: 3.2, delay: 1.6 },
];

const LEFT_SPARKLES = [
  { x: '8%', y: '36%', dur: 2.4, delay: 0.3 },
  { x: '18%', y: '44%', dur: 2.8, delay: 1.2 },
];

const RIGHT_SPARKLES = [
  { x: '88%', y: '34%', dur: 2.2, delay: 0.7 },
  { x: '80%', y: '42%', dur: 2.6, delay: 1.7 },
];

function NaturalezaBackdrop() {
  return (
    <div aria-hidden="true" className={layer}>
      {/* Rayos de sol, uno por lado. */}
      <div
        className="absolute -top-[10%] left-[6%] h-[70vh] w-[16vw] rotate-[18deg] opacity-30 blur-2xl"
        style={{ background: 'linear-gradient(to bottom, hsl(50 80% 85% / 0.6), transparent 70%)' }}
      />
      <div
        className="absolute -top-[10%] right-[6%] h-[60vh] w-[14vw] -rotate-[14deg] opacity-20 blur-2xl"
        style={{ background: 'linear-gradient(to bottom, hsl(50 80% 85% / 0.5), transparent 70%)' }}
      />

      {/* Arboles, dos capas por franja. */}
      <svg className="absolute bottom-0 left-0 h-[22vh] opacity-50" style={{ width: SIDE_W }} viewBox="0 0 300 200" preserveAspectRatio="none" fill="none">
        {LEFT_BACK_TREES.map((tree, index) => (
          <path key={index} d={pineTree(tree.x, tree.h, tree.w, 200)} fill="hsl(120 20% 55%)" />
        ))}
      </svg>
      <svg className="absolute bottom-0 left-0 h-[28vh] opacity-80" style={{ width: SIDE_W }} viewBox="0 0 300 240" preserveAspectRatio="none" fill="none">
        {LEFT_FRONT_TREES.map((tree, index) => (
          <path key={index} d={pineTree(tree.x, tree.h, tree.w, 240)} fill="hsl(120 30% 20%)" />
        ))}
      </svg>
      <svg className="absolute bottom-0 right-0 h-[22vh] opacity-50" style={{ width: SIDE_W }} viewBox="0 0 300 200" preserveAspectRatio="none" fill="none">
        {RIGHT_BACK_TREES.map((tree, index) => (
          <path key={index} d={pineTree(tree.x, tree.h, tree.w, 200)} fill="hsl(120 20% 55%)" />
        ))}
      </svg>
      <svg className="absolute bottom-0 right-0 h-[28vh] opacity-80" style={{ width: SIDE_W }} viewBox="0 0 300 240" preserveAspectRatio="none" fill="none">
        {RIGHT_FRONT_TREES.map((tree, index) => (
          <path key={index} d={pineTree(tree.x, tree.h, tree.w, 240)} fill="hsl(120 30% 20%)" />
        ))}
      </svg>

      {[...LEFT_FIREFLIES, ...RIGHT_FIREFLIES].map((firefly, index) => (
        <span
          key={index}
          className="absolute h-1.5 w-1.5 rounded-full"
          style={{
            left: firefly.x,
            top: firefly.y,
            backgroundColor: 'hsl(70 90% 70%)',
            boxShadow: '0 0 10px 3px hsl(70 90% 70% / 0.8)',
            animation: `gc-firefly-float ${firefly.floatDur}s ease-in-out ${firefly.delay}s infinite, gc-twinkle ${firefly.twinkleDur}s ease-in-out ${firefly.delay}s infinite`,
          }}
        />
      ))}

      {[...LEFT_SPARKLES, ...RIGHT_SPARKLES].map((sparkle, index) => (
        <svg
          key={index}
          className="absolute h-3 w-3 opacity-80"
          style={{ left: sparkle.x, top: sparkle.y, animation: `gc-twinkle ${sparkle.dur}s ease-in-out ${sparkle.delay}s infinite` }}
          viewBox="0 0 24 24"
          fill="hsl(80 90% 75%)"
        >
          <path d="M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z" />
        </svg>
      ))}
    </div>
  );
}

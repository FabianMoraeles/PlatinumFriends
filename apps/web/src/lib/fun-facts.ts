export interface FunFact {
  emoji: string;
  text: string;
  /** De que estadistica sale esta comparacion, para poder decirlo en la UI. */
  basis: 'playtime' | 'achievements';
}

export interface FunFactStats {
  playtimeMinutes: number;
  achievementsUnlocked: number;
}

interface PlaytimeFact {
  emoji: string;
  /** Horas que equivalen a "una unidad" de esta comparacion. */
  unitHours: number;
  singular: string;
  plural: string;
}

const PLAYTIME_FACTS: PlaytimeFact[] = [
  { emoji: '🏋️', unitHours: 1, singular: 'sesion de gimnasio de una hora', plural: 'sesiones de gimnasio de una hora' },
  { emoji: '🎬', unitHours: 2, singular: 'pelicula completa', plural: 'peliculas completas' },
  { emoji: '😴', unitHours: 8, singular: 'noche de sueño de 8 horas', plural: 'noches de sueño de 8 horas' },
  { emoji: '💼', unitHours: 8, singular: 'jornada laboral completa', plural: 'jornadas laborales completas' },
  { emoji: '🏃', unitHours: 4, singular: 'maraton corrido', plural: 'maratones corridos' },
  { emoji: '📖', unitHours: 20, singular: 'lectura completa de "El Quijote"', plural: 'lecturas completas de "El Quijote"' },
  { emoji: '✈️', unitHours: 14, singular: 'vuelo sin escalas a Tokio', plural: 'vuelos sin escalas a Tokio' },
  { emoji: '🎓', unitHours: 480, singular: 'semestre universitario completo', plural: 'semestres universitarios completos' },
  { emoji: '☕', unitHours: 5 / 60, singular: 'taza de cafe preparada', plural: 'tazas de cafe preparadas' },
  { emoji: '🍿', unitHours: 3 / 60, singular: 'bolsa de palomitas de microondas', plural: 'bolsas de palomitas de microondas' },
  { emoji: '🚿', unitHours: 10 / 60, singular: 'ducha de 10 minutos', plural: 'duchas de 10 minutos' },
  { emoji: '📺', unitHours: 10, singular: 'serie entera maratoneada de una sentada', plural: 'series enteras maratoneadas de una sentada' },
];

const ACHIEVEMENT_FACTS: Array<{
  emoji: string;
  ratio: (achievements: number) => number;
  singular: string;
  plural: string;
}> = [
  {
    emoji: '🗼',
    ratio: (achievements) => (achievements * 0.2) / 330,
    singular: 'Torre Eiffel de escalones subidos (cada logro, un escalon de 20 cm)',
    plural: 'Torres Eiffel de escalones subidos (cada logro, un escalon de 20 cm)',
  },
  {
    emoji: '🦒',
    ratio: (achievements) => (achievements * 1.6) / 500,
    singular: 'vez la altura de una jirafa en piezas de Lego apiladas',
    plural: 'veces la altura de una jirafa en piezas de Lego apiladas',
  },
  {
    emoji: '🪙',
    ratio: (achievements) => (achievements * 2) / 100,
    singular: 'metro de monedas apiladas',
    plural: 'metros de monedas apiladas',
  },
];

function describe(count: number, singular: string, plural: string): string {
  const noun = Math.abs(count - 1) < 0.05 ? singular : plural;
  return `${formatMultiplier(count)} ${noun}`;
}

function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

/** Baraja deterministica (mismo seed, mismo orden) para variar los datos sin sortear en cada render. */
function seededPick(poolSize: number, seed: number, count: number): number[] {
  const indices = Array.from({ length: poolSize }, (_, i) => i);
  let state = seed;
  const rand = () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };

  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  return indices.slice(0, Math.min(count, poolSize));
}

function formatMultiplier(value: number): string {
  if (value >= 10) return Math.round(value).toLocaleString('es');
  return value.toLocaleString('es', { maximumFractionDigits: 1 });
}

/** Comparaciones absurdas para presumir (o hundirse) frente a tus amigos, derivadas de tus stats. */
export function buildFunFacts(stats: FunFactStats, seed: string, playtimeCount = 3): FunFact[] {
  const facts: FunFact[] = [];
  const hours = stats.playtimeMinutes / 60;

  if (hours >= 0.5) {
    const eligible = PLAYTIME_FACTS.map((fact) => ({ fact, count: hours / fact.unitHours })).filter(
      ({ count }) => count >= 0.1,
    );
    const picked = seededPick(eligible.length, hashSeed(`${seed}:playtime`), playtimeCount);
    for (const index of picked) {
      const { fact, count } = eligible[index];
      facts.push({ emoji: fact.emoji, text: describe(count, fact.singular, fact.plural), basis: 'playtime' });
    }
  }

  if (stats.achievementsUnlocked > 0) {
    const [index] = seededPick(ACHIEVEMENT_FACTS.length, hashSeed(`${seed}:achievements`), 1);
    const achievementFact = ACHIEVEMENT_FACTS[index];
    const ratio = achievementFact.ratio(stats.achievementsUnlocked);
    facts.push({
      emoji: achievementFact.emoji,
      text: describe(ratio, achievementFact.singular, achievementFact.plural),
      basis: 'achievements',
    });
  }

  return facts;
}

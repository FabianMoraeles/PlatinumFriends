import { buildFunFacts, type FunFactStats } from '@/lib/fun-facts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber, formatPlaytime } from '@/lib/utils';

/** Tarjeta de comparaciones absurdas ("4000h jugadas = X sesiones de gimnasio"). */
export function FunFactsCard({
  title,
  stats,
  seed,
}: {
  title: string;
  stats: FunFactStats;
  seed: string;
}) {
  const facts = buildFunFacts(stats, seed);
  if (facts.length === 0) return null;

  const playtimeFacts = facts.filter((fact) => fact.basis === 'playtime');
  const achievementFacts = facts.filter((fact) => fact.basis === 'achievements');

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {playtimeFacts.length > 0 && (
          <FunFactGroup
            caption={`Segun tus ${formatPlaytime(stats.playtimeMinutes)} jugadas`}
            facts={playtimeFacts}
          />
        )}
        {achievementFacts.length > 0 && (
          <FunFactGroup
            caption={`Segun tus ${formatNumber(stats.achievementsUnlocked)} logros desbloqueados`}
            facts={achievementFacts}
          />
        )}
      </CardContent>
    </Card>
  );
}

function FunFactGroup({
  caption,
  facts,
}: {
  caption: string;
  facts: Array<{ emoji: string; text: string }>;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted">{caption}</p>
      {facts.map((fact, index) => (
        <div
          key={index}
          className="flex items-center gap-2.5 rounded-field border border-line bg-overlay/40 px-3 py-2 text-sm text-ink"
        >
          <span className="shrink-0 text-base" aria-hidden="true">
            {fact.emoji}
          </span>
          <span>{fact.text}</span>
        </div>
      ))}
    </div>
  );
}

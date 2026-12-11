'use client';

import { SparkIcon } from '@/components/icons';
import { askChat } from '@/lib/chat-events';

export function LockedAchievement({
  userGameId,
  gameName,
  name,
  description,
  facts = null,
}: {
  userGameId: string;
  gameName: string;
  name: string;
  description: string | null;
  /** Categoria y rareza del trofeo, si se conocen. */
  facts?: string | null;
}) {
  function ask() {
    const detail = description ? ` (${description})` : '';
    askChat(
      `Como consigo el logro "${name}" de ${gameName}?${detail} Dame los pasos para lograrlo.`,
      userGameId,
    );
  }

  return (
    <button
      type="button"
      onClick={ask}
      className="group w-full rounded-field border border-dashed border-line px-3 py-2 text-left opacity-70 transition-[opacity,border-color] hover:border-line-strong hover:opacity-100"
    >
      <p className="text-sm font-medium text-ink">{name}</p>
      {description && <p className="text-xs leading-relaxed text-muted">{description}</p>}
      {facts && <p className="numeric pt-0.5 text-[0.6875rem] text-muted/80">{facts}</p>}
      <p className="mt-1 flex items-center gap-1 text-[0.6875rem] text-accent-dim opacity-0 transition-opacity group-hover:opacity-100">
        <SparkIcon className="h-3 w-3" />
        Preguntarle a Gemini como conseguirlo
      </p>
    </button>
  );
}

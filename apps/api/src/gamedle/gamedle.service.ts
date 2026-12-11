import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { GamedleComparison, GamedleGameFacts, GamedleGuessResult, GamedleState } from '@gc/types';
import { SteamAdapter } from '../integrations/steam/steam.adapter';

export const GAMEDLE_MAX_GUESSES = 8;

/**
 * Pool curado y verificado a mano de appids de Steam bien conocidos. Esto NO
 * es una tabla de "juegos" en la base de datos: solo decide cual es el
 * secreto de cada dia. Toda la info de pistas (año, genero, logros...) sale
 * de Steam al momento de cada partida, nunca se guarda.
 */
export const APPID_POOL = [
  440, 620, 400, 220, 730, 570, 105600, 550, 4000, 271590, 1174180, 359550, 1091500, 367520,
  812140, 588650, 292030, 413150, 381210, 252490, 1245620, 335300, 814380, 1030300, 268910,
  1938090, 1145360, 1517290, 578080, 291550, 304930, 322170, 594650, 275850, 1237970, 582010,
  1145350, 632470, 1938010, 632360, 976730, 1462040, 397540, 251570, 236390, 8930,
];

const CACHE_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class GamedleService {
  private readonly factsCache = new Map<number, { facts: GamedleGameFacts | null; expiresAt: number }>();

  constructor(private readonly steam: SteamAdapter) {}

  getState(): GamedleState {
    return { date: today(), maxGuesses: GAMEDLE_MAX_GUESSES };
  }

  async guess(input: string, attemptNumber: number): Promise<GamedleGuessResult> {
    const date = today();
    const secretAppId = secretAppIdFor(date);

    const match = await this.steam.searchGame(input);
    if (!match) {
      throw new BadRequestException(`No encontramos "${input}" en la tienda de Steam`);
    }

    const [guessedFacts, secretFacts] = await Promise.all([
      this.factsFor(match.appId),
      this.factsFor(secretAppId),
    ]);

    if (!guessedFacts) {
      throw new BadRequestException(`No pudimos leer los datos de "${match.name}" en Steam`);
    }
    if (!secretFacts) {
      // No deberia pasar nunca: el pool esta verificado a mano. Si Steam
      // falla puntualmente para el secreto de hoy, es mejor avisar que
      // fallar a medias.
      throw new ServiceUnavailableException('No se pudo preparar el juego de hoy. Intentalo en un rato.');
    }

    const correct = guessedFacts.appId === secretFacts.appId;
    const gameOver = correct || attemptNumber >= GAMEDLE_MAX_GUESSES;

    return {
      date,
      name: guessedFacts.name,
      coverUrl: guessedFacts.coverUrl,
      correct,
      gameOver,
      comparison: compare(guessedFacts, secretFacts),
      secretReveal: gameOver ? { name: secretFacts.name, coverUrl: secretFacts.coverUrl } : null,
    };
  }

  private async factsFor(appId: number): Promise<GamedleGameFacts | null> {
    const cached = this.factsCache.get(appId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.facts;
    }

    const facts = await this.steam.getGameFacts(appId);
    this.factsCache.set(appId, { facts, expiresAt: Date.now() + CACHE_TTL_MS });
    return facts;
  }
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Hash estable: la misma fecha siempre cae en el mismo indice del pool, para
 * que todo el mundo juegue el mismo secreto ese dia. */
export function secretAppIdFor(date: string): number {
  let hash = 0;
  for (let i = 0; i < date.length; i += 1) {
    hash = (hash * 31 + date.charCodeAt(i)) >>> 0;
  }
  return APPID_POOL[hash % APPID_POOL.length];
}

function compare(guessed: GamedleGameFacts, secret: GamedleGameFacts): GamedleComparison {
  return {
    year: yearComparison(guessed.releaseYear, secret.releaseYear),
    achievementsTotal: countComparison(guessed.achievementsTotal, secret.achievementsTotal),
    genres: setComparison(guessed.genres, secret.genres),
    developers: setComparison(guessed.developers, secret.developers),
    publishers: setComparison(guessed.publishers, secret.publishers),
    gameModes: setComparison(guessed.gameModes, secret.gameModes),
    esrbRating: esrbComparison(guessed.esrbRating, secret.esrbRating),
    platforms: platformComparison(guessed.platforms, secret.platforms),
  };
}

function yearComparison(guessedYear: number | null, secretYear: number | null) {
  if (guessedYear === null || secretYear === null) {
    return { value: guessedYear, direction: null };
  }
  const direction: 'up' | 'down' | 'equal' =
    guessedYear === secretYear ? 'equal' : guessedYear < secretYear ? 'up' : 'down';
  return { value: guessedYear, direction };
}

function countComparison(guessedCount: number, secretCount: number) {
  const direction: 'up' | 'down' | 'equal' =
    guessedCount === secretCount ? 'equal' : guessedCount < secretCount ? 'up' : 'down';
  return { value: guessedCount, direction };
}

function setComparison(guessedValues: string[], secretValues: string[]) {
  const secretSet = new Set(secretValues.map(normalize));
  const guessedSet = new Set(guessedValues.map(normalize));
  const overlap = [...guessedSet].some((value) => secretSet.has(value));
  const identical =
    guessedSet.size === secretSet.size && [...guessedSet].every((value) => secretSet.has(value));

  return { value: guessedValues, match: identical ? ('full' as const) : overlap ? ('partial' as const) : ('none' as const) };
}

function esrbComparison(guessed: string | null, secret: string | null) {
  if (!guessed || !secret) {
    return { value: guessed, match: 'none' as const };
  }
  return { value: guessed, match: normalize(guessed) === normalize(secret) ? ('full' as const) : ('none' as const) };
}

function platformComparison(guessed: GamedleGameFacts['platforms'], secret: GamedleGameFacts['platforms']) {
  const keys = ['windows', 'mac', 'linux'] as const;
  const identical = keys.every((key) => guessed[key] === secret[key]);
  const overlap = keys.some((key) => guessed[key] && secret[key]);

  return { value: guessed, match: identical ? ('full' as const) : overlap ? ('partial' as const) : ('none' as const) };
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}

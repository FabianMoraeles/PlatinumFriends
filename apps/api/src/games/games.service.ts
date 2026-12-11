import { Injectable, NotFoundException } from '@nestjs/common';
import type { GameSummary, Platform } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { slugifyGameName } from './game-slug';

/**
 * Catalogo propio, construido progresivamente (seccion 13 de la propuesta):
 * los juegos entran por sincronizacion de Steam o por registro manual, y
 * `Game` es canonico e independiente de cualquier proveedor.
 */
@Injectable()
export class GamesService {
  constructor(private readonly prisma: PrismaService) {}

  async listPlatforms(): Promise<Platform[]> {
    const platforms = await this.prisma.platform.findMany({ orderBy: { name: 'asc' } });

    return platforms.map((platform) => ({
      id: platform.id,
      slug: platform.slug as Platform['slug'],
      name: platform.name,
      usesPlatinum: platform.usesPlatinum,
      hasIntegration: platform.hasIntegration,
    }));
  }

  async search(query: string, limit = 20): Promise<GameSummary[]> {
    const term = query.trim();
    if (term.length < 2) {
      return [];
    }

    const games = await this.prisma.game.findMany({
      where: { name: { contains: term, mode: 'insensitive' } },
      orderBy: [{ name: 'asc' }],
      take: Math.min(limit, 50),
      select: { id: true, slug: true, name: true, coverUrl: true },
    });

    return games;
  }

  async findById(gameId: string): Promise<GameSummary> {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      select: { id: true, slug: true, name: true, coverUrl: true },
    });

    if (!game) {
      throw new NotFoundException('Juego no encontrado');
    }

    return game;
  }

  /**
   * Busca un juego por nombre o lo crea. Es lo que permite registrar a mano un
   * juego de Nintendo que no esta en ningun catalogo.
   */
  async findOrCreateByName(name: string): Promise<GameSummary> {
    const trimmed = name.trim();

    const existing = await this.prisma.game.findFirst({
      where: { name: { equals: trimmed, mode: 'insensitive' } },
      select: { id: true, slug: true, name: true, coverUrl: true },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.game.create({
      data: { slug: await this.uniqueSlug(trimmed), name: trimmed },
      select: { id: true, slug: true, name: true, coverUrl: true },
    });
  }

  private async uniqueSlug(name: string): Promise<string> {
    const base = slugifyGameName(name);

    for (let attempt = 0; attempt < 50; attempt += 1) {
      const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const taken = await this.prisma.game.findUnique({ where: { slug }, select: { id: true } });
      if (!taken) {
        return slug;
      }
    }

    return `${base}-${Date.now()}`;
  }
}

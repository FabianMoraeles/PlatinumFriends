import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@gc/database';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user_1',
    username: 'diego_gamer',
    displayName: 'Diego',
    avatarUrl: null,
    bio: null,
    onboardedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    identities: [{ provider: 'DISCORD', providerUsername: 'diego.gamer' }],
    ...overrides,
  };
}

describe('UsersService', () => {
  let service: UsersService;
  let prisma: { user: { findUnique: Mock; update: Mock } };

  beforeEach(async () => {
    prisma = { user: { findUnique: vi.fn(), update: vi.fn() } };

    const moduleRef = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = moduleRef.get(UsersService);
  });

  describe('findCurrentById', () => {
    it('expone el estado de onboarding y las identidades en minusculas', async () => {
      prisma.user.findUnique.mockResolvedValue(userRow({ onboardedAt: new Date() }));

      const user = await service.findCurrentById('user_1');

      expect(user.onboarded).toBe(true);
      expect(user.identities).toEqual([{ provider: 'discord', providerUsername: 'diego.gamer' }]);
      expect(user.createdAt).toBe('2026-01-01T00:00:00.000Z');
    });

    it('lanza 404 si el usuario ya no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findCurrentById('fantasma')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateProfile', () => {
    it('normaliza el username antes de guardarlo', async () => {
      prisma.user.update.mockResolvedValue(userRow({ username: 'diego_gamer' }));

      await service.updateProfile('user_1', { username: 'Diego.Gamer' });

      expect(prisma.user.update.mock.calls[0][0].data.username).toBe('diego_gamer');
    });

    it('marca el onboarding como completado con una fecha', async () => {
      prisma.user.update.mockResolvedValue(userRow({ onboardedAt: new Date() }));

      await service.updateProfile('user_1', { displayName: 'Diego', completeOnboarding: true });

      expect(prisma.user.update.mock.calls[0][0].data.onboardedAt).toBeInstanceOf(Date);
    });

    it('no toca onboardedAt en ediciones normales', async () => {
      prisma.user.update.mockResolvedValue(userRow());

      await service.updateProfile('user_1', { displayName: 'Diego' });

      expect(prisma.user.update.mock.calls[0][0].data).not.toHaveProperty('onboardedAt');
    });

    it('rechaza un username reservado que chocaria con una ruta', async () => {
      await expect(service.updateProfile('user_1', { username: 'settings' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rechaza un nombre visible vacio', async () => {
      await expect(service.updateProfile('user_1', { displayName: '   ' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('guarda la bio vacia como null', async () => {
      prisma.user.update.mockResolvedValue(userRow());

      await service.updateProfile('user_1', { bio: '   ' });

      expect(prisma.user.update.mock.calls[0][0].data.bio).toBeNull();
    });

    it('traduce la colision de username a un 409', async () => {
      prisma.user.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '7.10.0',
          meta: {
            driverAdapterError: {
              cause: { constraint: { index: 'users_username_key' }, table: 'users' },
            },
          },
        }),
      );

      await expect(service.updateProfile('user_1', { username: 'carlos' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('checkUsernameAvailability', () => {
    it('marca como libre un username que nadie usa', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.checkUsernameAvailability('carlos', 'user_1')).resolves.toEqual({
        username: 'carlos',
        available: true,
      });
    });

    it('considera disponible el username propio', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user_1' });

      await expect(service.checkUsernameAvailability('diego_gamer', 'user_1')).resolves.toMatchObject(
        { available: true },
      );
    });

    it('marca como ocupado el username de otra persona', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user_2' });

      await expect(service.checkUsernameAvailability('carlos', 'user_1')).resolves.toMatchObject({
        available: false,
      });
    });

    it('no consulta la base de datos si el formato ya es invalido', async () => {
      const result = await service.checkUsernameAvailability('ab', 'user_1');

      expect(result.available).toBe(false);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('findPublicByUsername', () => {
    it('busca en minusculas para que la URL no distinga mayusculas', async () => {
      prisma.user.findUnique.mockResolvedValue(userRow());

      await service.findPublicByUsername('Diego_Gamer');

      expect(prisma.user.findUnique.mock.calls[0][0].where.username).toBe('diego_gamer');
    });

    it('lanza 404 cuando el perfil no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findPublicByUsername('nadie')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

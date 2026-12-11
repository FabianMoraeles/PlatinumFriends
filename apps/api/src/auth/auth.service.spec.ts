import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@gc/database';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import type { OAuthLoginDto } from './dto/oauth-login.dto';

const discordProfile: OAuthLoginDto = {
  provider: 'discord',
  providerAccountId: '123456789012345678',
  displayName: 'Diego',
  providerUsername: 'diego.gamer',
  email: 'diego@example.com',
  avatarUrl: 'https://cdn.discordapp.com/avatars/1/abc.png',
};

// Colision de unicidad tal y como la reporta Prisma 7 con el adaptador de Postgres.
function uniqueViolation(index: string) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '7.10.0',
    meta: {
      modelName: 'User',
      driverAdapterError: {
        cause: { kind: 'UniqueConstraintViolation', constraint: { index }, table: 'users' },
      },
    },
  });
}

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

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { create: Mock; findUnique: Mock };
    authIdentity: { findUnique: Mock; update: Mock };
  };

  beforeEach(async () => {
    prisma = {
      user: { create: vi.fn(), findUnique: vi.fn() },
      authIdentity: { findUnique: vi.fn(), update: vi.fn() },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        UsersService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: JwtService,
          useValue: { signAsync: vi.fn().mockResolvedValue('signed.jwt.token') },
        },
        {
          provide: ConfigService,
          useValue: { get: vi.fn().mockReturnValue(3600) },
        },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  describe('primer login', () => {
    it('crea el perfil con un username derivado del nombre de Discord', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(userRow());

      const grant = await service.loginWithOAuth(discordProfile);

      expect(grant.isNewUser).toBe(true);
      expect(grant.user.username).toBe('diego_gamer');
      expect(grant.user.onboarded).toBe(false);
      expect(grant.accessToken).toBe('signed.jwt.token');
      expect(grant.accessTokenExpiresAt).toBeGreaterThan(Date.now());

      const args = prisma.user.create.mock.calls[0][0];
      expect(args.data.username).toBe('diego_gamer');
      expect(args.data.identities.create).toMatchObject({
        provider: 'DISCORD',
        providerAccountId: discordProfile.providerAccountId,
      });
    });

    it('registra la creacion del perfil como actividad', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(userRow());

      await service.loginWithOAuth(discordProfile);

      expect(prisma.user.create.mock.calls[0][0].data.activities.create).toMatchObject({
        type: 'PROFILE_CREATED',
      });
    });

    it('prueba otro username cuando el primero ya esta ocupado', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue(null);
      prisma.user.create
        .mockRejectedValueOnce(uniqueViolation('users_username_key'))
        .mockRejectedValueOnce(uniqueViolation('users_username_key'))
        .mockResolvedValue(userRow({ username: 'diego_gamer3' }));

      const grant = await service.loginWithOAuth(discordProfile);

      expect(grant.user.username).toBe('diego_gamer3');
      expect(prisma.user.create).toHaveBeenCalledTimes(3);
      expect(prisma.user.create.mock.calls.map((call) => call[0].data.username)).toEqual([
        'diego_gamer',
        'diego_gamer2',
        'diego_gamer3',
      ]);
    });

    it('usa un fallback cuando el nombre de Discord no deja nada usable', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(userRow({ username: 'player' }));

      await service.loginWithOAuth({
        ...discordProfile,
        providerUsername: '!!!',
        displayName: '???',
      });

      expect(prisma.user.create.mock.calls[0][0].data.username).toBe('player');
    });

    it('propaga errores que no son colisiones de username', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue(null);
      prisma.user.create.mockRejectedValue(new Error('la base de datos esta caida'));

      await expect(service.loginWithOAuth(discordProfile)).rejects.toThrow(
        'la base de datos esta caida',
      );
    });
  });

  describe('logins posteriores', () => {
    it('reutiliza la misma cuenta en vez de crear otra', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue({ userId: 'user_1' });
      prisma.authIdentity.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue(userRow({ onboardedAt: new Date() }));

      const grant = await service.loginWithOAuth(discordProfile);

      expect(grant.isNewUser).toBe(false);
      expect(grant.user.id).toBe('user_1');
      expect(grant.user.onboarded).toBe(true);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('actualiza los datos de Discord pero no toca el perfil de Game Circle', async () => {
      prisma.authIdentity.findUnique.mockResolvedValue({ userId: 'user_1' });
      prisma.authIdentity.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue(userRow());

      await service.loginWithOAuth({ ...discordProfile, providerUsername: 'diego.nuevo' });

      const updateArgs = prisma.authIdentity.update.mock.calls[0][0];
      expect(updateArgs.data).toMatchObject({ providerUsername: 'diego.nuevo' });
      expect(updateArgs.data).not.toHaveProperty('username');
      expect(updateArgs.data).not.toHaveProperty('displayName');
    });
  });

  describe('refresh', () => {
    it('emite un token nuevo sin volver a pasar por Discord', async () => {
      prisma.user.findUnique.mockResolvedValue(userRow({ onboardedAt: new Date() }));

      const grant = await service.refresh('user_1');

      expect(grant.accessToken).toBe('signed.jwt.token');
      expect(grant.isNewUser).toBe(false);
      expect(prisma.authIdentity.findUnique).not.toHaveBeenCalled();
    });
  });
});

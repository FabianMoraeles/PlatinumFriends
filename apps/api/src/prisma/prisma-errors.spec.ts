import { describe, expect, it } from 'vitest';
import { Prisma } from '@gc/database';
import { isUniqueViolation, violatesUniqueField } from './prisma-errors';

/**
 * Forma exacta que devuelve Prisma 7 con @prisma/adapter-pg: la causa va
 * anidada dentro de driverAdapterError, no en meta.cause.
 */
function prisma7UniqueViolation(index: string, table: string) {
  return new Prisma.PrismaClientKnownRequestError(
    `Invalid \`this.prisma.user.create()\` invocation

Unique constraint failed on the constraint: \`${index}\``,
    {
      code: 'P2002',
      clientVersion: '7.10.0',
      meta: {
        modelName: 'User',
        driverAdapterError: {
          cause: {
            originalCode: '23505',
            originalMessage: `duplicate key value violates unique constraint "${index}"`,
            kind: 'UniqueConstraintViolation',
            constraint: { index },
            table,
          },
        },
      },
    },
  );
}

/** Forma que devolvia Prisma 6, todavia soportada. */
function prisma6UniqueViolation(target: string[]) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.0.0',
    meta: { target },
  });
}

describe('violatesUniqueField', () => {
  it('reconoce la colision de username en el formato de Prisma 7', () => {
    const error = prisma7UniqueViolation('users_username_key', 'users');

    expect(violatesUniqueField(error, 'username')).toBe(true);
    expect(violatesUniqueField(error, 'providerAccountId')).toBe(false);
  });

  it('reconoce la colision de identidad de Discord', () => {
    const error = prisma7UniqueViolation(
      'auth_identities_provider_providerAccountId_key',
      'auth_identities',
    );

    expect(violatesUniqueField(error, 'providerAccountId')).toBe(true);
    expect(violatesUniqueField(error, 'username')).toBe(false);
  });

  it('sigue entendiendo el formato antiguo con target', () => {
    expect(violatesUniqueField(prisma6UniqueViolation(['username']), 'username')).toBe(true);
    expect(violatesUniqueField(prisma6UniqueViolation(['email']), 'username')).toBe(false);
  });

  it('ignora errores que no son violaciones de unicidad', () => {
    const notFound = new Prisma.PrismaClientKnownRequestError('No encontrado', {
      code: 'P2025',
      clientVersion: '7.10.0',
    });

    expect(isUniqueViolation(notFound)).toBe(false);
    expect(violatesUniqueField(notFound, 'username')).toBe(false);
    expect(violatesUniqueField(new Error('boom'), 'username')).toBe(false);
    expect(violatesUniqueField(null, 'username')).toBe(false);
  });

  it('no se deja enganar por el fragmento de codigo que Prisma mete en el mensaje', () => {
    // El mensaje completo incluye las lineas de origen, que aqui mencionan
    // la palabra "username" aunque la colision sea de otra restriccion.
    const error = new Prisma.PrismaClientKnownRequestError(
      [
        'Invalid `this.prisma.user.create()` invocation',
        '  71     const username = usernameCandidate(seed, attempt);',
        'Unique constraint failed on the constraint: `auth_identities_provider_providerAccountId_key`',
      ].join('\n'),
      {
        code: 'P2002',
        clientVersion: '7.10.0',
        meta: {
          driverAdapterError: {
            cause: {
              constraint: { index: 'auth_identities_provider_providerAccountId_key' },
              table: 'auth_identities',
            },
          },
        },
      },
    );

    expect(violatesUniqueField(error, 'username')).toBe(false);
    expect(violatesUniqueField(error, 'providerAccountId')).toBe(true);
  });

  it('no confunde la restriccion de userId con la de username', () => {
    const error = prisma7UniqueViolation('auth_identities_userId_provider_key', 'auth_identities');

    expect(violatesUniqueField(error, 'username')).toBe(false);
  });
});

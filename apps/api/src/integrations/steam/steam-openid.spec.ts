import { describe, expect, it, vi } from 'vitest';
import { buildAuthorizationUrl, verifyAssertion } from './steam-openid';

const validParams = {
  'openid.mode': 'id_res',
  'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198000000000',
  'openid.identity': 'https://steamcommunity.com/openid/id/76561198000000000',
  'openid.sig': 'firma',
  'openid.signed': 'mode,identity,claimed_id',
  state: 'jwt-del-usuario',
};

function fetchReturning(body: string, ok = true) {
  return vi.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, text: async () => body });
}

describe('buildAuthorizationUrl', () => {
  it('pide a Steam que elija el identificador', () => {
    const url = new URL(
      buildAuthorizationUrl('http://localhost:4000/api/v1/integrations/steam/callback', 'http://localhost:4000'),
    );

    expect(url.origin + url.pathname).toBe('https://steamcommunity.com/openid/login');
    expect(url.searchParams.get('openid.mode')).toBe('checkid_setup');
    expect(url.searchParams.get('openid.identity')).toBe(
      'http://specs.openid.net/auth/2.0/identifier_select',
    );
    expect(url.searchParams.get('openid.return_to')).toContain('/integrations/steam/callback');
  });
});

describe('verifyAssertion', () => {
  it('acepta una respuesta que Steam confirma', async () => {
    const result = await verifyAssertion(validParams, fetchReturning('ns:http://...\nis_valid:true\n'));

    expect(result).toEqual({ ok: true, steamId: '76561198000000000' });
  });

  it('rechaza la respuesta si Steam dice que no es valida', async () => {
    const result = await verifyAssertion(validParams, fetchReturning('is_valid:false\n'));

    expect(result.ok).toBe(false);
  });

  it('no se fia de un steamId inventado sin pasar por Steam', async () => {
    // Este es el ataque que evita el check_authentication: alguien construye
    // la URL de vuelta a mano con el id de otra persona.
    const fetchImpl = fetchReturning('is_valid:false\n');

    const result = await verifyAssertion(
      { ...validParams, 'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198999999999' },
      fetchImpl,
    );

    expect(result.ok).toBe(false);
    expect(fetchImpl).toHaveBeenCalled();
  });

  it('exige el modo id_res', async () => {
    const fetchImpl = fetchReturning('is_valid:true\n');

    const result = await verifyAssertion({ ...validParams, 'openid.mode': 'cancel' }, fetchImpl);

    expect(result.ok).toBe(false);
    // Ni siquiera llega a preguntar a Steam.
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rechaza un claimed_id con formato inesperado', async () => {
    const result = await verifyAssertion(
      { ...validParams, 'openid.claimed_id': 'https://evil.example.com/openid/id/76561198000000000' },
      fetchReturning('is_valid:true\n'),
    );

    expect(result.ok).toBe(false);
  });

  it('reenvia a Steam solo los parametros openid, con el modo cambiado', async () => {
    const fetchImpl = fetchReturning('is_valid:true\n');

    await verifyAssertion(validParams, fetchImpl);

    const body = new URLSearchParams(fetchImpl.mock.calls[0][1].body as string);
    expect(body.get('openid.mode')).toBe('check_authentication');
    expect(body.get('openid.sig')).toBe('firma');
    // El state es nuestro, no de Steam.
    expect(body.get('state')).toBeNull();
  });

  it('no revienta si Steam no responde', async () => {
    const result = await verifyAssertion(validParams, vi.fn().mockRejectedValue(new Error('red caida')));

    expect(result.ok).toBe(false);
  });
});

describe('errores de Steam que ve el usuario', () => {
  it('un perfil privado se explica, no se convierte en un 500', async () => {
    const { SteamAccessError } = await import('./steam.client');
    const error = new SteamAccessError(403, 'Comprueba que "Detalles del juego" sea publico');

    // Extiende HttpException, asi que Nest responde 400 con el motivo dentro.
    expect(error.getStatus()).toBe(400);
    expect(error.message).toContain('Detalles del juego');
  });

  it('el rate limit de Steam se traduce a 429', async () => {
    const { SteamAccessError } = await import('./steam.client');

    expect(new SteamAccessError(429, 'demasiadas peticiones').getStatus()).toBe(429);
  });

  it('sin API key la respuesta dice donde conseguirla', async () => {
    const { SteamNotConfiguredError } = await import('./steam.client');
    const error = new SteamNotConfiguredError();

    expect(error.getStatus()).toBe(503);
    expect(error.message).toContain('steamcommunity.com/dev/apikey');
  });
});

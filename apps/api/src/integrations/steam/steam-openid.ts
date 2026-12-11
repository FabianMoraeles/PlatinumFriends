/**
 * OpenID 2.0 de Steam ("Sign in through Steam").
 *
 * Por que este rodeo en vez de pedir el SteamID a mano: pegar un id ajeno
 * dejaria a cualquiera reclamar la biblioteca de otro. El ida y vuelta con
 * Steam demuestra que la cuenta es de quien la vincula. Ademas no necesita
 * API key, asi que vincular funciona aunque STEAM_API_KEY no este puesta.
 */

const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login';
const OPENID_NS = 'http://specs.openid.net/auth/2.0';
const OPENID_IDENTIFIER_SELECT = 'http://specs.openid.net/auth/2.0/identifier_select';
const CLAIMED_ID_PATTERN = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;

/** URL a la que se manda al usuario para que Steam confirme su identidad. */
export function buildAuthorizationUrl(returnTo: string, realm: string): string {
  const url = new URL(STEAM_OPENID_ENDPOINT);

  url.searchParams.set('openid.ns', OPENID_NS);
  url.searchParams.set('openid.mode', 'checkid_setup');
  url.searchParams.set('openid.return_to', returnTo);
  url.searchParams.set('openid.realm', realm);
  url.searchParams.set('openid.identity', OPENID_IDENTIFIER_SELECT);
  url.searchParams.set('openid.claimed_id', OPENID_IDENTIFIER_SELECT);

  return url.toString();
}

export type VerificationResult =
  | { ok: true; steamId: string }
  | { ok: false; reason: string };

/**
 * Comprueba la respuesta de Steam.
 *
 * Los parametros llegan por la URL del navegador, asi que no son de fiar: hay
 * que devolverselos a Steam con `check_authentication` para que confirme que
 * los firmo el. Sin este paso cualquiera podria inventarse un steamId.
 */
export async function verifyAssertion(
  params: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<VerificationResult> {
  if (params['openid.mode'] !== 'id_res') {
    return { ok: false, reason: 'Steam no devolvio una afirmacion de identidad' };
  }

  const claimedId = params['openid.claimed_id'];
  const match = claimedId ? CLAIMED_ID_PATTERN.exec(claimedId) : null;
  if (!match) {
    return { ok: false, reason: 'Steam devolvio un identificador con un formato inesperado' };
  }

  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key.startsWith('openid.') && value !== undefined) {
      body.set(key, value);
    }
  }
  body.set('openid.mode', 'check_authentication');

  let response: Response;
  try {
    response = await fetchImpl(STEAM_OPENID_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, reason: 'No se pudo contactar con Steam para verificar el acceso' };
  }

  if (!response.ok) {
    return { ok: false, reason: `Steam respondio ${response.status} al verificar` };
  }

  const text = await response.text();
  if (!/is_valid\s*:\s*true/i.test(text)) {
    return { ok: false, reason: 'Steam no valido la respuesta. Vuelve a intentarlo.' };
  }

  return { ok: true, steamId: match[1] };
}

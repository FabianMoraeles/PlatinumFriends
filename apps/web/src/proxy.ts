import { NextResponse, type NextRequest } from 'next/server';
import { wakingPage } from '@/lib/waking-page';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/onboarding',
  '/settings',
  '/juegos',
  '/estadisticas',
  '/metas',
  '/circulo',
  '/comparar',
];

const SESSION_COOKIES = ['authjs.session-token', '__Secure-authjs.session-token'];

/** El hosting gratuito duerme la API a los 15 minutos sin visitas; esto, con margen. */
const AWAKE_FOR_MS = 10 * 60_000;
const HEALTH_TIMEOUT_MS = 4_000;

let awakeUntil = 0;

export async function proxy(request: NextRequest) {
  // Corte barato antes de renderizar: si no hay cookie de sesion, ni siquiera
  // llegamos a las rutas privadas. La comprobacion real la hace cada pagina
  // contra la API.
  const { pathname } = request.nextUrl;
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (!hasSession && PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Solo al abrir paginas: una accion no puede contestar con otra pagina.
  if (request.method === 'GET') {
    const awake = await isApiAwake();
    if (request.headers.has(wakingPage.pollHeader)) {
      return new NextResponse(null, { status: awake ? 204 : 503 });
    }
    if (!awake) {
      return new NextResponse(wakingPage.html, {
        status: 503,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
  }

  return NextResponse.next();
}

/** Preguntar ya la despierta, asi que basta con insistir. */
async function isApiAwake(): Promise<boolean> {
  if (Date.now() < awakeUntil) return true;

  const apiUrl = process.env.API_URL ?? 'http://localhost:4000/api/v1';
  try {
    const response = await fetch(`${apiUrl}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!response.ok) return false;
  } catch {
    return false;
  }

  awakeUntil = Date.now() + AWAKE_FOR_MS;
  return true;
}

export const config = {
  // Todas las paginas. Fuera quedan los recursos y las rutas de Auth.js.
  matcher: ['/((?!api/|_next/|.*\\.[^/]+$).*)'],
};

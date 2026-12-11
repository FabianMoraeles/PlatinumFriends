import type { Metadata } from 'next';
import {
  Cinzel_Decorative,
  Cormorant_Garamond,
  Inter,
  Orbitron,
  Playfair_Display,
  Quicksand,
  VT323,
} from 'next/font/google';
import { ChatWidgetGate } from '@/components/chat-widget-gate';
import { SiteHeader } from '@/components/site-header';
import { ThemeBackdrop } from '@/components/theme-backdrop';
import { getCurrentUser } from '@/lib/session';
import { DEFAULT_THEME, themeStyle } from '@/lib/theme';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const playfair = Playfair_Display({ subsets: ['latin'], display: 'swap', variable: '--font-playfair' });
const vt323 = VT323({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-vt323' });
const quicksand = Quicksand({ subsets: ['latin'], display: 'swap', variable: '--font-quicksand' });
const cinzelDecorative = Cinzel_Decorative({
  subsets: ['latin'],
  weight: ['400', '700', '900'],
  display: 'swap',
  variable: '--font-cinzel-decorative',
});
const orbitron = Orbitron({ subsets: ['latin'], display: 'swap', variable: '--font-orbitron' });
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-cormorant',
});

const fontVariables = [
  inter.variable,
  playfair.variable,
  vt323.variable,
  quicksand.variable,
  cinzelDecorative.variable,
  orbitron.variable,
  cormorant.variable,
].join(' ');

export const metadata: Metadata = {
  title: {
    default: 'Game Circle',
    template: '%s - Game Circle',
  },
  description:
    'Centraliza tus juegos completados entre plataformas y compara tu progreso con tus amigos.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // El estilo (paleta, tipografia, esquinas, claro/oscuro) vive como variables
  // CSS en <html>, leido de la preferencia guardada del usuario: asi toda la
  // interfaz se transforma sola, sin parpadeo, porque ya viaja en el HTML del
  // servidor. Las fuentes de todos los estilos se cargan siempre, pero el
  // navegador solo descarga el archivo de la que --gc-font-sans referencia.
  const user = await getCurrentUser();
  const theme = user?.theme ?? DEFAULT_THEME;

  return (
    <html lang="es" data-theme={theme} style={themeStyle(theme)} className={fontVariables}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <ThemeBackdrop theme={theme} />
        <SiteHeader />

        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10 sm:py-14">{children}</main>

        <footer className="border-t border-line/70">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-5 text-xs text-muted">
            <span>Game Circle</span>
            <span>Fase 1 &middot; perfiles con Discord</span>
          </div>
        </footer>

        <ChatWidgetGate />
      </body>
    </html>
  );
}

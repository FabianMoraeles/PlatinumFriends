/**
 * Pagina de espera mientras la API arranca. Es HTML suelto y no una ruta de
 * Next.js porque el layout de la aplicacion ya necesita a la API para pintarse.
 */

const POLL_HEADER = 'x-gc-despertando';

export const wakingPage = {
  /** Cabecera con la que la propia pagina pregunta si ya puede recargar. */
  pollHeader: POLL_HEADER,
  html: `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Despertando - Game Circle</title>
<style>
  html { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: hsl(240 24% 4%); color: hsl(240 14% 74%); font: 1rem/1.6 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 24rem; padding: 1.5rem; text-align: center; }
  h1 { margin: 1.25rem 0 .5rem; font-size: 1.25rem; color: #fff; }
  p { margin: 0; }
  svg { width: 3rem; color: hsl(252 83% 68%); animation: spin 1.6s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { svg { animation: none; } }
</style>
</head>
<body>
<main>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 1-6.01 2.49" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
  <h1>Despertando Game Circle</h1>
  <p role="status">Se duerme cuando nadie la usa. Tarda cerca de un minuto y entra sola.</p>
</main>
<script>
  const started = Date.now();
  async function check() {
    try {
      const response = await fetch(location.href, { headers: { '${POLL_HEADER}': '1' }, cache: 'no-store' });
      if (response.ok) return location.reload();
    } catch {}
    if (Date.now() - started > 150000) {
      document.querySelector('[role=status]').textContent = 'Esta tardando mas de lo normal. Puede que haya un problema; seguimos intentandolo.';
    }
    setTimeout(check, 3000);
  }
  setTimeout(check, 3000);
</script>
</body>
</html>`,
};

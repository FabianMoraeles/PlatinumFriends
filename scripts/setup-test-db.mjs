// Crea (si no existe) y migra la base de datos que usan las pruebas de
// integracion, para no tocar nunca la de desarrollo.
import { execFileSync } from 'node:child_process';

const DB = 'gamecircle_test';
const URL = `postgresql://gamecircle:gamecircle@localhost:5433/${DB}?schema=public`;

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: 'inherit', shell: true, ...options });
}

try {
  run('docker', ['exec', 'gc-postgres', 'psql', '-U', 'gamecircle', '-d', 'postgres', '-c', `"CREATE DATABASE ${DB}"`]);
} catch {
  console.log(`La base ${DB} ya existia.`);
}

run('pnpm', ['--filter', '@gc/database', 'exec', 'prisma', 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: URL },
});

console.log(`Base de pruebas lista en ${DB}.`);

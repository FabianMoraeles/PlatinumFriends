import { Prisma } from '@gc/database';

const UNIQUE_VIOLATION = 'P2002';

interface ConstraintCause {
  constraint?: { index?: string; fields?: string[] };
  table?: string;
  originalMessage?: string;
}

interface UniqueViolationMeta {
  /** Prisma 6 describia la colision aqui. */
  target?: string[] | string;
  cause?: ConstraintCause;
  /** Prisma 7 con driver adapter la anida un nivel mas adentro. */
  driverAdapterError?: { cause?: ConstraintCause };
}

export function isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

/**
 * El nombre de la restriccion violada viene en un sitio distinto segun la
 * version de Prisma y el adaptador, asi que reunimos todas las pistas en un
 * unico texto en vez de depender de una sola.
 *
 * Del mensaje solo se extrae la linea de la restriccion: el mensaje completo
 * incluye un fragmento del codigo que la provoco y daria falsos positivos.
 */
function constraintDescriptor(error: Prisma.PrismaClientKnownRequestError): string {
  const meta = error.meta as UniqueViolationMeta | undefined;
  const causes = [meta?.cause, meta?.driverAdapterError?.cause].filter(
    (cause): cause is ConstraintCause => Boolean(cause),
  );

  return [
    Array.isArray(meta?.target) ? meta.target.join(',') : meta?.target,
    ...causes.flatMap((cause) => [
      cause.constraint?.index,
      cause.constraint?.fields?.join(','),
      cause.originalMessage,
    ]),
    constraintFromMessage(error.message),
  ]
    .filter(Boolean)
    .join('|')
    .toLowerCase();
}

function constraintFromMessage(message: string): string | undefined {
  return /unique constraint failed on the (?:constraint|fields):\s*`?\(?([^`\n)]+)/i.exec(message)?.[1];
}

/** True si la violacion de unicidad afecta al campo indicado. */
export function violatesUniqueField(error: unknown, field: string): boolean {
  return isUniqueViolation(error) && constraintDescriptor(error).includes(field.toLowerCase());
}

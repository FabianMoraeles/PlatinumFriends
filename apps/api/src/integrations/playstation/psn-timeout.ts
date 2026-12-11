const REQUEST_TIMEOUT_MS = 15_000;

/**
 * `psn-api` no pone limite de tiempo a sus peticiones, asi que lo ponemos aqui.
 * Lanza TypeError, igual que `fetch` cuando falla la red.
 */
export async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new TypeError('PlayStation tardo demasiado en responder')),
      REQUEST_TIMEOUT_MS,
    );
  });

  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

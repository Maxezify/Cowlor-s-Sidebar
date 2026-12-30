/**
 * Un seul calcul long à la fois. Les demandes arrivées pendant ce temps se
 * résument à la dernière : sans cela, elles feraient la queue pour rien.
 */
export function latest<A>(job: (request: A) => Promise<void>): (request: A) => void {
  let running = false;
  let waiting: { request: A } | undefined;
  const run = async (request: A): Promise<void> => {
    if (running) return void (waiting = { request });
    running = true;
    try {
      await job(request);
    } catch (e) {
      console.error('[Repère]', e);
    }
    running = false;
    const next = waiting;
    waiting = undefined;
    if (next) void run(next.request);
  };
  return (request) => void run(request);
}

/* Un script de page Twitch ne peut pas ouvrir le « worker » d'une extension : l'index de Repère
   travaille donc dans la page, par petites tranches (cf. SLICE dans la construction). */
import type { FromWorker, ToWorker } from '@/lib/search/remote';
import { SearchSession } from '@/lib/search/session';

export default class IndexLocal {
  onmessage: ((e: { data: FromWorker }) => void) | null = null;
  private readonly session = new SearchSession((progress) => this.rendre({ progress }));

  private rendre(data: FromWorker): void {
    this.onmessage?.({ data });
  }
  postMessage({ id, method, args }: ToWorker): void {
    queueMicrotask(async () => {
      try {
        const result = await (this.session[method] as (...a: unknown[]) => unknown)(...args);
        this.rendre({ id, result });
      } catch (e) {
        this.rendre({ id, error: e instanceof Error ? e.message : String(e) });
      }
    });
  }
  terminate(): void {}
}

import { sumarDias } from './fechas.ts';

/** Un gasto en efectivo que la persona anotó. No existe en ningún otro lugar: solo lo recupera una copia de seguridad. */
export interface Manual { fecha: string; centavos: number; que: string; cambiado: string }

/** El efectivo sacado hace más de esto se da por gastado: lo que se anote después ya no se descuenta de ese retiro. */
export const DIAS_EFECTIVO = 31;

/**
 * Un retiro ya cuenta como gasto. Cada gasto anotado se descuenta del retiro más reciente que todavía alcance,
 * para no sumar dos veces el mismo dinero. Devuelve cuánto de cada retiro ya está anotado.
 */
export function repartir(retiros: { id: string; fecha: string; centavos: number }[], manuales: Manual[]): Map<string, number> {
  const usado = new Map<string, number>(), recientes = [...retiros].sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const g of [...manuales].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    let falta = g.centavos;
    const limite = sumarDias(g.fecha, -DIAS_EFECTIVO);
    for (const r of recientes) {
      if (!falta || r.fecha < limite) break;
      if (r.fecha > g.fecha) continue;
      const toma = Math.min(falta, r.centavos - (usado.get(r.id) ?? 0));
      if (toma) usado.set(r.id, (usado.get(r.id) ?? 0) + toma);
      falta -= toma;
    }
  }
  return usado;
}

/** Lee un monto escrito con coma o con punto: "1,5", "1.50", "$1.234,50". Devuelve null si no se entiende. */
export function centavosDe(texto: string): number | null {
  const s = texto.replace(/[$\s]/g, '');
  const m = s.match(/^(\d+|\d{1,3}(?:([.,])\d{3})+)?(?:([.,])(\d{1,2}))?$/);
  if (!m || (!m[1] && !m[4]) || (m[2] && m[2] === m[3])) return null;
  const n = Number((m[1] ?? '0').replace(/[.,]/g, '')) * 100 + Number((m[4] ?? '').padEnd(2, '0'));
  return n > 0 && n <= 10_000_000 ? n : null;
}

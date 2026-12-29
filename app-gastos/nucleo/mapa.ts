import type { Barra } from './tipos.ts';

/** Gasto acumulado día por día, sin pasar de `hasta`. */
export function acumulado(barras: Barra[], hasta: string): number[] {
  let s = 0;
  return barras.filter((b) => b.desde <= hasta).map((b) => (s += b.centavos));
}

/** De 0 (sin gasto) a 4 (los días de más gasto). Compara contra los otros días, así un gasto enorme no apaga a los demás. */
export function niveles(barras: Barra[]): number[] {
  const l = barras.map((b) => b.centavos).filter((x) => x > 0).sort((a, b) => a - b);
  return barras.map((b) => (b.centavos > 0 ? 1 + Math.min(3, Math.floor((l.indexOf(b.centavos) * 4) / l.length)) : 0));
}

/** Monto que cabe en un cuadro del calendario: 23, 940, 1,2k o 15k. */
export function breve(centavos: number): string {
  const d = Math.round(centavos / 100);
  if (d < 1) return '';
  if (d < 1000) return String(d);
  const k = Math.round(d / 100) / 10;
  return `${k < 10 ? String(k).replace('.', ',') : Math.round(d / 1000)}k`;
}

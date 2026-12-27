/** Fechas como texto AAAA-MM-DD, siempre en hora de Ecuador (UTC-5, sin cambio de horario). */
export type Periodo = 'dia' | 'semana' | 'mes' | 'trimestre' | 'anio' | 'rango';
export interface Tramo { desde: string; hasta: string }

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const DIA = 86400000;
const ms = (f: string) => Date.parse(`${f}T00:00:00Z`);
const texto = (n: number) => new Date(n).toISOString().slice(0, 10);

export const hoyEcuador = (ahora = Date.now()) => texto(ahora - 5 * 3600000);
export const sumarDias = (f: string, n: number) => texto(ms(f) + n * DIA);
export const diasEntre = (t: Tramo) => Math.round((ms(t.hasta) - ms(t.desde)) / DIA) + 1;
export const diaSemana = (f: string) => new Date(ms(f)).getUTCDay();
export const partes = (f: string) => f.split('-').map(Number) as [number, number, number];

export function esFecha(f: unknown): f is string {
  return typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(ms(f)) && texto(ms(f)) === f;
}

const primero = (anio: number, mes0: number) => texto(Date.UTC(anio, mes0, 1));
const meses = (anio: number, mes0: number, n: number): Tramo => ({ desde: primero(anio, mes0), hasta: sumarDias(primero(anio, mes0 + n), -1) });

/** Tramo del periodo que contiene la fecha. */
export function tramo(p: Exclude<Periodo, 'rango'>, f: string): Tramo {
  const [a, m] = partes(f);
  if (p === 'dia') return { desde: f, hasta: f };
  if (p === 'semana') { const lunes = sumarDias(f, -((diaSemana(f) + 6) % 7)); return { desde: lunes, hasta: sumarDias(lunes, 6) }; }
  if (p === 'mes') return meses(a, m - 1, 1);
  if (p === 'trimestre') return meses(a, Math.floor((m - 1) / 3) * 3, 3);
  return meses(a, 0, 12);
}

/** El periodo siguiente (1) o anterior (-1). Un rango se mueve su mismo número de días. */
export function vecino(p: Periodo, t: Tramo, paso: 1 | -1): Tramo {
  if (p === 'rango') {
    const n = diasEntre(t) * paso;
    return { desde: sumarDias(t.desde, n), hasta: sumarDias(t.hasta, n) };
  }
  return tramo(p, paso === 1 ? sumarDias(t.hasta, 1) : sumarDias(t.desde, -1));
}

/** Tramo anterior para comparar. Si el periodo aún no termina, se compara con los mismos días del anterior. */
export function anterior(p: Periodo, t: Tramo, hoy: string): Tramo {
  const a = vecino(p, t, -1);
  if (hoy < t.desde || hoy >= t.hasta) return a;
  const corte = sumarDias(a.desde, diasEntre({ desde: t.desde, hasta: hoy }) - 1);
  return { desde: a.desde, hasta: corte < a.hasta ? corte : a.hasta };
}

export const mayusculaInicial = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function nombreDia(f: string): string {
  const [, m, d] = partes(f);
  return `${DIAS[diaSemana(f)]} ${d} de ${MESES[m - 1]}`;
}
export function fechaCorta(f: string): string {
  const [a, m, d] = partes(f);
  return `${d} ${MESES[m - 1].slice(0, 3)} ${a}`;
}
export function nombreTramo(p: Periodo, t: Tramo): string {
  const [a, m] = partes(t.desde);
  if (p === 'dia') return `${nombreDia(t.desde)} de ${a}`;
  if (p === 'mes') return `${MESES[m - 1]} ${a}`;
  if (p === 'trimestre') return `${MESES[m - 1].slice(0, 3)} a ${MESES[m + 1].slice(0, 3)} ${a}`;
  if (p === 'anio') return String(a);
  return `${fechaCorta(t.desde)} al ${fechaCorta(t.hasta)}`;
}

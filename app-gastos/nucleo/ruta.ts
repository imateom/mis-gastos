import { mismaCuenta } from '../../lector-avisos/src/conciliar.ts';
import type { Entidad, Movimiento, Parte } from '../../lector-avisos/src/lector.ts';
import type { Ruta } from './tipos.ts';

/** De qué cuenta a qué cuenta fue el dinero que la persona movió entre lo suyo. */

/** Cuenta que algún aviso dejó claro de qué entidad es. */
export interface Conocida { entidad: string; cuenta: string; nombre: string | null }

export const ENTIDAD: Record<Entidad, string> = { jep: 'JEP', pichincha: 'Pichincha', diners: 'Diners', titanium: 'Titanium', jardin_azuayo: 'Jardín Azuayo' };
const CORTA: Record<string, string> = { [ENTIDAD.jardin_azuayo]: 'JA' };

const ESCRITA: [RegExp, Entidad][] = [
  [/jard[ií]n azuayo/i, 'jardin_azuayo'], [/\bjep\b|juventud ecuatoriana/i, 'jep'], [/pichincha/i, 'pichincha'], [/titanium/i, 'titanium'], [/diners/i, 'diners'],
];
/** Las que solo avisan a quien envía desde esa misma entidad. */
const ENVIA = /^(pichincha-|ja-pagos$|ja-transferencia$|jep-transferencia$)/;
/** En estos, la cuenta del aviso es de la entidad que avisa. En una compra puede ser el número de la tarjeta. */
const CON_CUENTA = new Set(['retiro', 'retiro_fallido', 'pago_servicio', 'cobro', 'cargo']);

const escrita = (s: string | null | undefined): string | null => {
  if (!s) return null;
  const e = ESCRITA.find(([re]) => re.test(s));
  return e ? ENTIDAD[e[1]] : s;
};
const final = (c: string) => c.match(/\d+$/)?.[0] ?? '', inicio = (c: string) => c.match(/^\d+/)?.[0] ?? '';

const palabras = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
/** Con dos nombres completos y distintos, los números iguales son casualidad. */
function otraPersona(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const x = palabras(a), y = palabras(b), [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  return !corto.every((p) => largo.some((q) => (p.length === 1 ? q.startsWith(p) : p === q)));
}

/** Además del final, que no se contradigan los primeros números cuando se ven. */
function coincide(a: string, b: string): boolean {
  const x = inicio(a), y = inicio(b);
  return mismaCuenta(a, b) && (!x || !y || x.startsWith(y) || y.startsWith(x));
}

const origenSeguro = (m: Movimiento) => {
  if (ENVIA.test(m.plantilla)) return ENTIDAD[m.entidad];
  // JEP avisa tanto lo que sale como lo que llega: si el destino es otra entidad, salió de JEP.
  const d = escrita(m.destino?.entidad);
  return m.entidad === 'jep' && d && d !== ENTIDAD.jep ? ENTIDAD.jep : null;
};

export function cuentasConocidas(movs: Iterable<Movimiento>): Conocida[] {
  const r = new Map<string, Conocida>();
  const anota = (entidad: string | null, p: Parte | null) => { if (entidad && p?.cuenta && final(p.cuenta)) r.set(`${entidad}|${p.cuenta}|${p.nombre}`, { entidad, cuenta: p.cuenta, nombre: p.nombre }); };
  for (const m of movs) {
    if (CON_CUENTA.has(m.tipo)) anota(ENTIDAD[m.entidad], { cuenta: m.cuenta, nombre: null, entidad: null });
    if (m.tipo !== 'transferencia') continue;
    anota(origenSeguro(m), m.origen);
    anota(escrita(m.destino?.entidad), m.destino);
  }
  return [...r.values()];
}

/** La entidad de una cuenta según otros avisos. Si dos entidades encajan igual de bien, no se adivina. */
function buscar(cuentas: string[], nombre: string | null, conocidas: Conocida[]): string | null {
  let mejor = 0, r = new Set<string>();
  for (const c of cuentas) for (const k of conocidas) {
    if (!coincide(c, k.cuenta) || otraPersona(nombre, k.nombre)) continue;
    const n = Math.min(final(c).length, final(k.cuenta).length);
    if (n > mejor) { mejor = n; r = new Set(); }
    if (n === mejor) r.add(k.entidad);
  }
  return r.size === 1 ? [...r][0] : null;
}

/** `avisos` son todos los del mismo movimiento. Devuelve null si no se sabe nada útil de alguno de los dos lados. */
export function ruta(avisos: Movimiento[], conocidas: Conocida[], propias: string[] = []): Ruta | null {
  const cuentas = (f: (m: Movimiento) => Parte | null) => avisos.map((m) => f(m)?.cuenta).filter((c): c is string => !!c && !!final(c));
  const deC = cuentas((m) => m.origen), aC = cuentas((m) => m.destino);
  const nombre = (f: (m: Movimiento) => Parte | null) => avisos.map((m) => f(m)?.nombre).find(Boolean) ?? null;
  const recibe = avisos.find((m) => m.tipo === 'pago_tarjeta_recibido');
  let de = avisos.map(origenSeguro).find(Boolean) ?? buscar(deC, nombre((m) => m.origen), conocidas);
  let a = (recibe && ENTIDAD[recibe.entidad]) ?? avisos.map((m) => escrita(m.destino?.entidad)).find(Boolean) ?? buscar(aC, nombre((m) => m.destino), conocidas);
  // Quien avisa es siempre uno de los dos lados.
  for (const m of avisos) {
    const e = ENTIDAD[m.entidad];
    if (!a && de && de !== e) a = e;
    if (!de && a && a !== e) de = e;
  }
  const numero = (l: string[]) => [...l, ...propias.filter((p) => l.some((c) => mismaCuenta(c, p)))].map((c) => final(c).slice(-4)).sort((x, y) => y.length - x.length)[0];
  const deN = numero(deC), aN = numero(aC);
  if (!(de || deN) || !(a || aN)) return null;
  const lado = (e: string | null | undefined, n: string | undefined, corto: boolean) =>
    e ? (corto ? CORTA[e] ?? e : e) + (n && (!corto || de === a) ? ` ·${n}` : '') : `·${n}`;
  return { aNombreDe: nombre((m) => m.destino), corta: `${lado(de, deN, true)} → ${lado(a, aN, true)}`, de: lado(de, deN, false), a: lado(a, aN, false) };
}

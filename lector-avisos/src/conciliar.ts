import type { Movimiento } from './lector.ts';

export interface Persona {
  /** Nombre como sale en los avisos; el orden no importa y puede faltar alguna palabra ("Ana Perez"). */
  nombres: string[];
  /** Últimos dígitos de cuentas propias. Solo cuentan donde el aviso no trae un nombre completo. */
  cuentasPropias?: string[];
}

export type Flujo = 'salida' | 'entrada' | 'interno' | 'anulado' | 'revisar';

export interface Conciliado<T extends Movimiento = Movimiento> {
  principal: T;
  /** Otros avisos del mismo movimiento. */
  respaldos: T[];
  flujo: Flujo;
  /** Lo que resta de tu dinero: monto más costo si sale, solo el costo si es entre cuentas propias. */
  gastoCentavos: number;
}

const palabras = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);

function mismoNombre(a: string, b: string): boolean {
  return palabras(a).sort().join(' ') === palabras(b).sort().join(' ');
}

/** Acepta nombres abreviados como "Ana Perez L". Pide al menos dos palabras y que todas estén en el completo. */
function nombreAbreviado(corto: string, completo: string): boolean {
  const resto = palabras(completo);
  const p = palabras(corto).sort((x, y) => y.length - x.length);
  if (p.filter((x) => x.length > 1).length < 2) return false;
  return p.every((x) => {
    const i = resto.findIndex((r) => (x.length === 1 ? r.startsWith(x) : r === x));
    if (i < 0) return false;
    resto.splice(i, 1);
    return true;
  });
}

/** Si el nombre de un aviso es el de la persona. Un solo nombre o apellido no alcanza para saberlo. */
export function esLaPersona(nombre: string, nombres: string[]): boolean {
  return nombres.some((n) => mismoNombre(nombre, n) || nombreAbreviado(n, nombre));
}

/** Con menos de dos palabras no se sabe de quién es. */
const nombreCompleto = (s: string | null | undefined): s is string => !!s && palabras(s).filter((x) => x.length > 1).length >= 2;

/** Dos nombres completos que casi no comparten palabras. Los bancos cambian el orden y a veces los recortan. */
function otroNombre(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!nombreCompleto(a) || !nombreCompleto(b)) return false;
  const y = new Set(palabras(b));
  return new Set(palabras(a).filter((x) => y.has(x))).size < 2;
}

const finalVisible = (c: string) => c.match(/\d+$/)?.[0] ?? '';

/** Compara los últimos dígitos visibles, porque cada entidad tapa la cuenta a su manera. */
export function mismaCuenta(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = finalVisible(a ?? ''), y = finalVisible(b ?? '');
  return Math.min(x.length, y.length) >= 2 && (x.endsWith(y) || y.endsWith(x));
}

/** Con menos dígitos en común, la cuenta de otra persona puede coincidir por azar. */
const DIGITOS_SEGUROS = 4;

/**
 * Si un lado de la transferencia es de la persona, según todos sus avisos. Manda el nombre: Jardín Azuayo
 * solo muestra dos dígitos. Sin nombre y con pocos dígitos en común devuelve null, que es no saber.
 */
function esPropio(partes: Movimiento['origen'][], { nombres, cuentasPropias = [] }: Persona): boolean | null {
  const escritos = partes.map((p) => p?.nombre).filter(nombreCompleto);
  if (escritos.some((n) => esLaPersona(n, nombres))) return true;
  let digitos = 0;
  for (const p of partes) for (const c of cuentasPropias)
    if (mismaCuenta(p?.cuenta, c)) digitos = Math.max(digitos, Math.min(finalVisible(p!.cuenta!).length, finalVisible(c).length));
  if (!digitos) return false;
  if (escritos.length && nombres.some(nombreCompleto)) return escritos.some((n) => nombres.some((c) => nombreAbreviado(n, c)));
  return digitos >= DIGITOS_SEGUROS || null;
}

const segundos = (m: Movimiento) => Date.parse(`${m.fecha}T${m.hora ?? '00:00:00'}Z`) / 1000;
const dia = (m: Movimiento) => Date.parse(`${m.fecha}T00:00:00Z`) / 86400000;

function mismaTransferencia(a: Movimiento, b: Movimiento): number | null {
  if (a.plantilla === b.plantilla || a.centavos !== b.centavos) return null;
  if (a.entidad === b.entidad && a.referencia && b.referencia) return null;
  if (!mismaCuenta(a.origen?.cuenta, b.origen?.cuenta) || !mismaCuenta(a.destino?.cuenta, b.destino?.cuenta)) return null;
  if (otroNombre(a.origen?.nombre, b.origen?.nombre) || otroNombre(a.destino?.nombre, b.destino?.nombre)) return null;
  if (a.hora && b.hora) {
    const d = Math.abs(segundos(a) - segundos(b));
    return d <= 180 ? d : null;
  }
  return a.fecha === b.fecha ? 86400 : null;
}

/** JEP avisa el reverso con la hora en que lo hace, sin la tarjeta y a veces con el comercio recortado. */
function reversoJep(compra: Movimiento, reverso: Movimiento): boolean {
  const a = palabras(compra.comercio ?? '').join(' '), b = palabras(reverso.comercio ?? '').join(' ');
  const d = segundos(reverso) - segundos(compra);
  return !!a && !!b && (`${a} `.startsWith(`${b} `) || `${b} `.startsWith(`${a} `)) && d >= 0 && d <= 30 * 86400;
}

export function conciliar<T extends Movimiento>(entrada: T[], persona: Persona): Conciliado<T>[] {
  const vistos = new Set<string>();
  const movs = entrada
    .filter((m) => {
      if (!m.referencia) return true;
      const k = `${m.entidad}|${m.referencia}|${m.tipo}|${m.centavos}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .sort((a, b) => segundos(a) - segundos(b));

  const grupos: Conciliado<T>[] = movs
    .filter((m) => m.tipo !== 'compra_anulada' && m.tipo !== 'retiro_fallido')
    .map((m) => ({ principal: m, respaldos: [], flujo: 'salida' as Flujo, gastoCentavos: 0 }));

  // Une de a pares, empezando por los más cercanos, para no juntar dos operaciones distintas.
  const unir = (tipoA: string, tipoB: string, distancia: (a: Movimiento, b: Movimiento) => number | null) => {
    const pares: [number, Conciliado<T>, Conciliado<T>][] = [];
    for (let i = 0; i < grupos.length; i++)
      for (let j = 0; j < grupos.length; j++) {
        const a = grupos[i], b = grupos[j];
        if (i === j || (tipoA === tipoB && i > j)) continue;
        if (a.principal.tipo !== tipoA || b.principal.tipo !== tipoB) continue;
        const d = distancia(a.principal, b.principal);
        if (d !== null) pares.push([d, a, b]);
      }
    const usados = new Set<Conciliado<T>>();
    for (const [, a, b] of pares.sort((x, y) => x[0] - y[0])) {
      if (usados.has(a) || usados.has(b)) continue;
      usados.add(a).add(b);
      a.respaldos.push(b.principal);
      grupos.splice(grupos.indexOf(b), 1);
    }
  };
  unir('transferencia', 'transferencia', mismaTransferencia);
  unir('pago_tarjeta', 'pago_tarjeta_recibido', (a, b) => {
    const d = dia(b) - dia(a);
    return a.centavos === b.centavos && d >= 0 && d <= 5 ? d : null;
  });

  for (const g of grupos) {
    const m = g.principal;
    const todos = [m, ...g.respaldos];
    const costo = Math.max(...todos.map((x) => x.costoCentavos));
    if (m.tipo === 'transferencia') {
      // Pichincha no escribe el nombre de origen: su aviso solo llega a quien envía.
      const sale = todos.every((x) => !x.origen?.nombre) || esPropio(todos.map((x) => x.origen), persona);
      const entra = esPropio(todos.map((x) => x.destino), persona);
      g.flujo = sale === null || entra === null ? 'revisar' : sale && entra ? 'interno' : sale ? 'salida' : entra ? 'entrada' : 'revisar';
    } else if (m.tipo === 'pago_tarjeta') {
      const n = m.destino?.nombre;
      g.flujo = g.respaldos.length || (n && persona.nombres.some((c) => nombreAbreviado(n, c) || nombreAbreviado(c, n))) ? 'interno' : 'salida';
    } else if (m.tipo === 'pago_tarjeta_recibido') g.flujo = 'interno';
    else if (m.tipo === 'corresponsal_recibido' || m.tipo === 'deposito') g.flujo = 'entrada';
    g.gastoCentavos = g.flujo === 'salida' ? m.centavos + costo : g.flujo === 'interno' ? costo : 0;
  }

  for (const x of movs) {
    const tipo = x.tipo === 'compra_anulada' ? 'compra' : x.tipo === 'retiro_fallido' ? 'retiro' : null;
    if (!tipo) continue;
    const g = grupos
      .filter((c) => {
        const m = c.principal;
        if (c.flujo === 'anulado' || m.tipo !== tipo || m.entidad !== x.entidad || m.centavos !== x.centavos) return false;
        if (x.plantilla === 'jep-reverso') return reversoJep(m, x);
        if (!mismaCuenta(m.cuenta, x.cuenta)) return false;
        return tipo === 'compra'
          ? m.comercio === x.comercio && segundos(m) === segundos(x)
          : m.comercio === x.comercio && Math.abs(segundos(m) - segundos(x)) <= 600;
      })
      .sort((a, b) => Math.abs(segundos(a.principal) - segundos(x)) - Math.abs(segundos(b.principal) - segundos(x)))[0];
    if (g) {
      g.respaldos.push(x);
      g.flujo = 'anulado';
      g.gastoCentavos = 0;
    }
  }
  return grupos;
}

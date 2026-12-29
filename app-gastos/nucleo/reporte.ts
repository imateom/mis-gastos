import { conciliar, type Persona } from '../../lector-avisos/src/conciliar.ts';
import type { Movimiento, Tipo } from '../../lector-avisos/src/lector.ts';
import { repartir, type Manual } from './efectivo.ts';
import { diasEntre, sumarDias, tramo, type Tramo } from './fechas.ts';
import { ENTIDAD, cuentasConocidas, ruta, type Conocida } from './ruta.ts';
import type { Barra, Correccion, Reporte, Suma, Vista } from './tipos.ts';

export type Guardado = Movimiento & { id: string };

/** Avisos del mismo movimiento pueden caer en días distintos: hay que leer un poco más allá del tramo. */
export const MARGEN_DIAS = 7;

const TIPO: Record<Tipo, string> = {
  compra: 'Compra', retiro: 'Retiro en cajero', transferencia: 'Transferencia', pago_servicio: 'Pago de servicio', cargo: 'Cargo',
  cobro: 'Cobro automático', pago_tarjeta: 'Pago de tarjeta', pago_tarjeta_recibido: 'Pago de tarjeta recibido',
  corresponsal: 'Operación en corresponsal', corresponsal_recibido: 'Depósito en corresponsal',
  deposito: 'Depósito en cajero', compra_anulada: 'Compra anulada', retiro_fallido: 'Retiro fallido',
};

const frase = (s: string) => s.toLocaleLowerCase('es').replace(/(^|[\s.\-/])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('es'));

function medio(m: Movimiento): string {
  const fin = (m.cuenta ?? m.origen?.cuenta ?? '').match(/\d+$/)?.[0].slice(-4);
  const nombre = ENTIDAD[m.entidad] + (m.tipo === 'compra' && m.entidad === 'jep' ? ' débito' : '');
  return fin ? `${nombre} ·${fin}` : nombre;
}

const reciente = (a: Vista, b: Vista) => (b.fecha + (b.hora ?? '')).localeCompare(a.fecha + (a.hora ?? ''));

export function vistas(movs: Guardado[], persona: Persona, correcciones: Map<string, Correccion>, t: Tramo, conocidas: Conocida[] = cuentasConocidas(movs)): Vista[] {
  // De dos avisos repetidos se queda el primero: que sea el que la persona corrigió.
  const orden = [...movs].sort((a, b) => Number(correcciones.has(b.id)) - Number(correcciones.has(a.id)));
  return conciliar(orden, persona)
    .filter((g) => g.principal.fecha >= t.desde && g.principal.fecha <= t.hasta)
    .map((g): Vista => {
      const m = g.principal, todos = [m, ...g.respaldos];
      const costo = Math.max(...todos.map((x) => x.costoCentavos));
      // Si luego llega otro aviso del mismo movimiento, la corrección se conserva.
      const corregido = g.flujo === 'anulado' ? undefined : todos.find((x) => correcciones.has(x.id));
      const flujo = corregido ? correcciones.get(corregido.id)! : g.flujo;
      const gasto = !corregido ? g.gastoCentavos : flujo === 'salida' ? m.centavos + costo : flujo === 'interno' ? costo : 0;
      const otro = flujo === 'entrada' ? m.origen?.nombre : m.destino?.nombre;
      const propio = flujo === 'interno' && m.tipo === 'transferencia';
      const concepto = todos.map((x) => x.concepto).find(Boolean) ?? null;
      const nombre = m.comercio ?? (propio ? null : otro);
      const lugar = m.tipo === 'retiro' ? m.comercio : null;
      const titulo = nombre && !lugar && m.tipo !== 'pago_tarjeta' ? frase(nombre) : propio ? 'Entre mis cuentas' : TIPO[m.tipo];
      return {
        id: corregido?.id ?? m.id, fecha: m.fecha, hora: m.hora, titulo,
        detalle: concepto ?? (lugar && frase(lugar)) ?? (titulo === TIPO[m.tipo] ? null : TIPO[m.tipo]),
        medio: medio(m), ruta: flujo === 'interno' ? ruta(todos, conocidas, persona.cuentasPropias) : null, entidad: m.entidad, tipo: m.tipo, flujo, leido: g.flujo,
        centavos: m.centavos, costoCentavos: costo, gastoCentavos: gasto, anotado: 0, corregido: !!corregido, avisos: todos.length,
      };
    })
    .sort(reciente);
}

/** Junta los gastos anotados a mano y descuenta de los retiros lo que ya se anotó. `retiros` son todos los guardados, de cualquier fecha. */
export function conEfectivo(l: Vista[], retiros: Vista[], manuales: Record<string, Manual>, t: Tramo): Vista[] {
  const usado = repartir(retiros.filter((r) => r.tipo === 'retiro' && r.flujo === 'salida'), Object.values(manuales));
  const propios = Object.entries(manuales).filter(([, g]) => g.fecha >= t.desde && g.fecha <= t.hasta).map(([id, g]): Vista => ({
    id, fecha: g.fecha, hora: null, titulo: g.que, detalle: null, medio: 'Efectivo', ruta: null, entidad: 'efectivo', tipo: 'efectivo', flujo: 'salida', leido: 'salida',
    centavos: g.centavos, costoCentavos: 0, gastoCentavos: g.centavos, anotado: 0, corregido: false, avisos: 0,
  }));
  return [...l.map((v) => { const n = usado.get(v.id); return n ? { ...v, anotado: n, gastoCentavos: v.gastoCentavos - n } : v; }), ...propios].sort(reciente);
}

const suma = (l: Vista[], f: (v: Vista) => number) => l.reduce((s, v) => s + f(v), 0);

/** Con qué nombre se muestra un gasto en los reportes. */
export const nombreGasto = (v: Vista) => (v.flujo === 'interno' ? 'Costos de transferencias' : v.tipo === 'retiro' ? 'Efectivo sin anotar' : v.titulo);

function agrupar(l: Vista[], nombre: (v: Vista) => string): Suma[] {
  const g = new Map<string, Suma>();
  for (const v of l) {
    const s = g.get(nombre(v)) ?? { nombre: nombre(v), centavos: 0, veces: 0 };
    s.centavos += v.gastoCentavos;
    s.veces++;
    g.set(s.nombre, s);
  }
  return [...g.values()].sort((a, b) => b.centavos - a.centavos);
}

/** Un día no lleva barras; hasta 31 días, una por día; más largo, una por mes. */
function barras(l: Vista[], t: Tramo): Barra[] {
  const n = diasEntre(t);
  if (n <= 1) return [];
  const r: Barra[] = [];
  for (let d = t.desde; d <= t.hasta;) {
    const fin = n <= 31 ? d : tramo('mes', d).hasta;
    const hasta = fin < t.hasta ? fin : t.hasta;
    r.push({ desde: d, hasta, centavos: suma(l.filter((v) => v.fecha >= d && v.fecha <= hasta), (v) => v.gastoCentavos) });
    d = sumarDias(hasta, 1);
  }
  return r;
}

export function resumir(l: Vista[], anteriores: Vista[] | null, t: Tramo): Reporte {
  const gastos = l.filter((v) => v.gastoCentavos > 0);
  const compras = gastos.filter((v) => v.tipo === 'compra');
  const de = (flujo: string, tipo?: string) => l.filter((v) => v.flujo === flujo && (!tipo || v.tipo === tipo));
  const pagos = [...de('interno', 'pago_tarjeta'), ...de('interno', 'pago_tarjeta_recibido')];
  return {
    ...t,
    gasto: suma(gastos, (v) => v.gastoCentavos),
    gastoAnterior: anteriores && suma(anteriores, (v) => v.gastoCentavos),
    tarjetas: suma(compras, (v) => v.gastoCentavos),
    efectivo: suma(gastos.filter((v) => v.tipo === 'efectivo'), (v) => v.gastoCentavos),
    entreCuentas: suma(l.filter((v) => v.flujo === 'interno' && !pagos.includes(v)), (v) => v.centavos),
    pagosTarjeta: suma(pagos, (v) => v.centavos),
    entradas: suma(de('entrada'), (v) => v.centavos),
    porRevisar: de('revisar').length,
    barras: barras(l, t),
    porComercio: agrupar(gastos, nombreGasto),
    porTarjeta: agrupar(compras, (v) => v.medio),
  };
}

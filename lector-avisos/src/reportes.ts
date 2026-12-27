// Corre dentro del teléfono: manda totales al programa de Gmail, que deja el reporte en el buzón de la misma persona.
import { ErrorAlRecoger, llamar, type Fuente } from './recoger.ts';

export type Frecuencia = 'semanal' | 'mensual' | 'trimestral' | 'anual';

/** Solo totales, en centavos. La lista de movimientos no sale del teléfono. */
export interface Totales {
  frecuencia: Frecuencia;
  /** Primer y último día del período completo (AAAA-MM-DD). La semana va de lunes a domingo. */
  desde: string;
  hasta: string;
  gasto: number;
  gastoAnterior: number | null;
  tarjetas: number;
  efectivo: number;
  entreCuentas: number;
  pagosTarjeta: number;
  entradas: number;
  /** Cuántos movimientos faltan por revisar. */
  porRevisar: number;
  /** Los de mayor gasto; se usan hasta cinco. */
  comercios: { nombre: string; centavos: number }[];
}

/**
 * Deja encendidas esas frecuencias y actualiza sus totales. Con la lista vacía apaga los reportes y borra lo guardado.
 * Conviene llamarla después de cada revisión, con el período en curso y el anterior de cada frecuencia.
 * Con `probar`, deja enseguida en el buzón el primero de `totales`.
 */
export async function programarReportes(
  fuente: Fuente, frecuencias: Frecuencia[], totales: Totales[], probar = false, pedir: typeof fetch = fetch,
): Promise<void> {
  // El cursor inválido hace que un programa viejo falle enseguida, en vez de ponerse a leer correos.
  const d = await llamar(fuente, { accion: 'reportes', cursor: '-', frecuencias, reportes: totales, probar }, pedir);
  if (d.error === 'programa') throw new ErrorAlRecoger('version', 'Para recibir reportes, actualiza el programa de tu Gmail.');
  if (!Array.isArray(d.reportes)) throw new ErrorAlRecoger('google', 'El programa de Gmail no pudo guardar el reporte.');
}

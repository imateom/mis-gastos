import type { Entidad, Tipo } from '../../lector-avisos/src/lector.ts';
import type { Frecuencia } from '../../lector-avisos/src/reportes.ts';
import type { Flujo } from '../../lector-avisos/src/conciliar.ts';
export type { Entidad, Flujo, Tipo };

/** Lo que la persona puede decir de un movimiento que la app no clasificó bien. */
export type Correccion = 'salida' | 'interno' | 'entrada';

/** Por ejemplo "JA → JEP", y cada lado con su número para el detalle. */
export interface Ruta { corta: string; de: string; a: string; /** Quién recibe, como lo escribe el banco: deja ver si la app se equivocó. */ aNombreDe: string | null }

export interface Vista {
  id: string;
  fecha: string;
  hora: string | null;
  titulo: string;
  detalle: string | null;
  /** Cuenta o tarjeta, por ejemplo "Diners ·777". */
  medio: string;
  /** Solo en lo que se movió entre lo propio, si se sabe de dónde a dónde fue. */
  ruta: Ruta | null;
  entidad: Entidad | 'efectivo';
  /** 'efectivo' es un gasto que la persona anotó a mano. */
  tipo: Tipo | 'efectivo';
  flujo: Flujo;
  /** Lo que la app entendió sola, sin la corrección de la persona. */
  leido: Flujo;
  centavos: number;
  costoCentavos: number;
  /** Lo único que se suma en los reportes de gasto. */
  gastoCentavos: number;
  /** De un retiro, cuánto ya se anotó como gasto en efectivo. No se cuenta otra vez. */
  anotado: number;
  corregido: boolean;
  /** Cuántos correos hablaron de este mismo movimiento. */
  avisos: number;
}

export interface Suma { nombre: string; centavos: number; veces: number }
export interface Barra { desde: string; hasta: string; centavos: number }
export interface Reporte {
  desde: string;
  hasta: string;
  gasto: number;
  /** null si los movimientos guardados empiezan después: comparar engañaría. */
  gastoAnterior: number | null;
  /** Consumos con tarjeta de débito o crédito. Son parte del gasto. */
  tarjetas: number;
  /** Gastos en efectivo anotados a mano. Son parte del gasto. */
  efectivo: number;
  /** Transferencias entre cuentas propias. No son gasto. */
  entreCuentas: number;
  /** Pagos de tarjetas de crédito. No son gasto: las compras ya se contaron. */
  pagosTarjeta: number;
  entradas: number;
  porRevisar: number;
  barras: Barra[];
  porComercio: Suma[];
  porTarjeta: Suma[];
}

export interface Yo {
  nombre: string;
  cuentasPropias: string[];
  gmail: { conectado: boolean; /** Con el botón de Google, y qué cuenta. Null si usa el programa de Gmail. */ google: string | null; /** Desde qué día hay movimientos. */ desde: string | null; revisado: string | null; ultimoAviso: string | null; leidos: number | null };
  sinLeer: { de: string; asunto: string; recibido: string }[];
  /** Cada cuánto llega el reporte a su Gmail; vacío si está apagado. */
  correo: Frecuencia[];
  fallaCorreo: string | null;
  /** Gastos anotados a mano que no están en la última copia de seguridad. */
  sinCopia: number;
}

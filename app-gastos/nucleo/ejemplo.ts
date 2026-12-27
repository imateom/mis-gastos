import type { Movimiento } from '../../lector-avisos/src/lector.ts';
import { diaSemana, partes, sumarDias } from './fechas.ts';
import { datosNuevos, type Datos } from './motor.ts';

const NOMBRE = 'ANA MARIA PEREZ LOPEZ';

/** Más de un año de movimientos inventados, siempre los mismos para una misma fecha. */
export function datosDeEjemplo(hoy: string): Datos {
  const datos = datosNuevos('PEREZ LOPEZ ANA MARIA');
  let s = 7;
  const azar = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const entre = (a: number, b: number) => Math.round((a + azar() * (b - a)) * 100);
  let n = 0;
  const guardar = (m: Partial<Movimiento> & Pick<Movimiento, 'entidad' | 'tipo' | 'centavos' | 'fecha'>) => {
    if (m.fecha > hoy) return;
    datos.movimientos[`ejemplo-${n++}`] = {
      plantilla: `${m.entidad}-${m.tipo}`, costoCentavos: 0, hora: null, comercio: null, cuenta: null,
      origen: null, destino: null, referencia: null, concepto: null, ...m,
    };
  };
  const hora = (h: number) => `${String(h).padStart(2, '0')}:${String(Math.floor(azar() * 60)).padStart(2, '0')}:00`;
  const PICHINCHA = { nombre: null, cuenta: '******4444', entidad: null };

  const compras: [string, number, number, number, Partial<Movimiento> & { entidad: Movimiento['entidad'] }][] = [
    ['CAFETERIA LA ESQUINA', 0.32, 2.5, 7, { entidad: 'jep' }],
    ['RESTAURANTE EL PATIO', 0.22, 6, 24, { entidad: 'diners', cuenta: '777' }],
    ['GASOLINERA DEL NORTE', 0.13, 15, 32, { entidad: 'titanium', cuenta: '888' }],
    ['FARMACIA SAN BLAS', 0.07, 4, 28, { entidad: 'pichincha', cuenta: '************6666' }],
    ['TIENDA DE ROPA NUBE', 0.03, 25, 90, { entidad: 'diners', cuenta: '777' }],
    ['LIBRERIA EL FARO', 0.04, 8, 30, { entidad: 'titanium', cuenta: '888' }],
  ];
  const [anio] = partes(hoy);
  for (let d = `${anio - 1}-10-01`; d <= hoy; d = sumarDias(d, 1)) {
    const [, , dia] = partes(d), semana = diaSemana(d);
    for (const [comercio, prob, a, b, medio] of compras) {
      if (azar() < prob * (semana === 0 ? 0.5 : semana === 6 ? 1.4 : 1)) guardar({ tipo: 'compra', centavos: entre(a, b), fecha: d, hora: hora(8 + Math.floor(azar() * 12)), comercio, ...medio });
    }
    if (semana === 6) guardar({ entidad: 'diners', cuenta: '777', tipo: 'compra', centavos: entre(38, 85), fecha: d, hora: hora(10), comercio: 'SUPERMERCADO EL VALLE' });
    if (semana >= 1 && semana <= 5 && azar() < 0.6) guardar({ entidad: 'jep', cuenta: '4060XXXX1111', tipo: 'pago_servicio', centavos: 40, fecha: d, hora: hora(7), comercio: 'TRANSPORTE' });
    if (dia === 1) guardar({ entidad: 'jep', tipo: 'transferencia', centavos: 145000, fecha: d, hora: hora(9), concepto: 'Sueldo', origen: { nombre: 'EMPRESA DE EJEMPLO', cuenta: '4061XXXX2222', entidad: null }, destino: { nombre: NOMBRE, cuenta: '4060XXXX1111', entidad: null } });
    if (dia === 3) guardar({ entidad: 'pichincha', tipo: 'transferencia', centavos: 32000, fecha: d, concepto: 'Arriendo', origen: PICHINCHA, destino: { nombre: 'RUIZ SOTO LUIS', cuenta: '******5555', entidad: null } });
    if (dia === 5) {
      const h = hora(18), monto = 10000 + Math.floor(azar() * 3) * 5000;
      // Dos avisos de la misma transferencia: la app debe contar una.
      guardar({ entidad: 'jardin_azuayo', plantilla: 'ja-transferencia', tipo: 'transferencia', centavos: monto, costoCentavos: 30, fecha: d, hora: h, concepto: 'Ahorro', origen: { nombre: NOMBRE, cuenta: '33XXX03', entidad: null }, destino: { nombre: NOMBRE, cuenta: '55XXXX4444', entidad: null } });
      guardar({ entidad: 'jardin_azuayo', plantilla: 'ja-transferencia-recibida', tipo: 'transferencia', centavos: monto, fecha: d, hora: h, concepto: 'Ahorro', origen: { nombre: NOMBRE, cuenta: '33XXX03', entidad: null }, destino: { nombre: NOMBRE, cuenta: '55XXXX4444', entidad: null } });
    }
    if (dia === 12) guardar({ entidad: 'jep', tipo: 'cobro', centavos: 2875, costoCentavos: 25, fecha: d, hora: hora(12), comercio: 'INTERNET HOGAR', cuenta: '406XXXXXX111' });
    if (dia === 15) {
      const monto = entre(180, 340);
      guardar({ entidad: 'pichincha', tipo: 'pago_tarjeta', centavos: monto, fecha: d, origen: PICHINCHA, destino: { nombre: 'Ana Perez L', cuenta: '3600******7777', entidad: 'BANCO DINERS CLUB' } });
      guardar({ entidad: 'diners', tipo: 'pago_tarjeta_recibido', centavos: monto, fecha: sumarDias(d, 1) });
    }
    if (dia === 9 || dia === 23) guardar({ entidad: 'jardin_azuayo', tipo: 'retiro', centavos: 4000, costoCentavos: 0, fecha: d, hora: hora(13), comercio: 'AGENCIA CENTRO', cuenta: 'XXXX303' });
  }
  const ayer = sumarDias(hoy, -1), antier = sumarDias(hoy, -2);
  guardar({ entidad: 'jep', tipo: 'compra', centavos: 475, fecha: hoy, comercio: 'CAFETERIA LA ESQUINA' });
  // El nombre vino incompleto: la app no adivina y pregunta.
  guardar({ entidad: 'jardin_azuayo', tipo: 'transferencia', centavos: 2500, fecha: ayer, hora: '16:20:00', concepto: 'Cuota', origen: { nombre: 'ANA PEREZ LOPEZ', cuenta: '88XXX08', entidad: null }, destino: { nombre: 'MORA VEGA ELENA', cuenta: '77XXXX9999', entidad: null } });
  for (const tipo of ['compra', 'compra_anulada'] as const) guardar({ entidad: 'titanium', tipo, centavos: 1899, fecha: antier, hora: '11:30:00', comercio: 'TIENDA EN LINEA', cuenta: '888' });
  const ahora = new Date().toISOString();
  for (const [i, [que, centavos, dias]] of ([['Pan', 150, 1], ['Frutas del mercado', 625, 3], ['Taxi', 200, 6]] as const).entries())
    (datos.manuales ??= {})[`mano-${i}`] = { fecha: sumarDias(hoy, -dias), centavos, que, cambiado: ahora };
  return { ...datos, cuentasPropias: ['3303', '4444'], fuente: { direccion: 'demostracion', clave: '' }, revisado: ahora, ultimoAviso: ahora };
}

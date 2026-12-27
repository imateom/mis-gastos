import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centavosDe, repartir } from '../nucleo/efectivo.ts';
import { tramo } from '../nucleo/fechas.ts';
import { Motor, datosNuevos, type Datos } from '../nucleo/motor.ts';

const HOY = '2026-12-27', MES = tramo('mes', HOY), NOVIEMBRE = tramo('mes', '2026-11-01');
const retiro = (fecha: string, centavos: number, costoCentavos = 0) => ({
  entidad: 'jep' as const, tipo: 'retiro' as const, plantilla: 'x', centavos, costoCentavos, fecha, hora: '10:00:00', comercio: null, cuenta: '1111', origen: null, destino: null, referencia: null, concepto: null,
});
function nuevo(movimientos: Datos['movimientos'] = {}) {
  let d: Datos = { ...datosNuevos('Ana Perez'), movimientos };
  return { m: new Motor(d, async (x) => { d = x; }, async () => ({ cursor: '', faltan: false })), datos: () => d };
}

test('montos con coma o con punto', () => {
  for (const [s, v] of [['1,5', 150], ['1.50', 150], ['$ 12', 1200], ['0,35', 35], [',35', 35], ['.5', 50], ['1.234,50', 123450], ['1,234.50', 123450], ['1.234', 123400], ['1234', 123400]] as const) assert.equal(centavosDe(s), v, s);
  for (const s of ['', '0', 'pan', '-5', '1,2,3', '1.234.5', '1,', '100000,01', '12,345,6']) assert.equal(centavosDe(s), null, s);
});

test('lo anotado se descuenta del retiro y no se suma dos veces', async () => {
  const { m } = nuevo({ r1: retiro('2026-11-28', 4000), r2: retiro('2026-12-20', 2000, 50) });
  const gasto = (t = MES) => m.reporte('mes', t, HOY).gasto;
  assert.equal(gasto(), 2050);
  await m.anotar({ centavos: 150, que: '  pan ', fecha: '2026-12-21' }, HOY);
  assert.equal(gasto(), 2050, 'el total no cambia, solo se sabe en qué se fue');
  const r = m.reporte('mes', MES, HOY);
  assert.equal(r.efectivo, 150);
  assert.deepEqual(r.porComercio.map((x) => [x.nombre, x.centavos]), [['Efectivo sin anotar', 1900], ['Pan', 150]]);

  // Pasa lo que queda del último retiro y sigue con el anterior, que está a menos de 31 días.
  await m.anotar({ centavos: 2350, que: 'Mercado', fecha: '2026-12-22' }, HOY);
  assert.equal(m.movimientos(MES).find((x) => x.id === 'r2')!.gastoCentavos, 50, 'queda el costo del cajero');
  assert.equal(gasto(), 2550);
  assert.equal(gasto(NOVIEMBRE), 3500, 'esos 5 dólares se gastaron en diciembre');
  assert.equal(gasto() + gasto(NOVIEMBRE), 6050);

  // Si la persona dijo que el retiro no fue gasto, lo anotado cuenta entero y no se descuenta de él.
  await m.corregir('r2', 'interno');
  assert.equal(m.movimientos(MES).find((x) => x.id === 'r2')!.gastoCentavos, 50);
  assert.equal(gasto() + gasto(NOVIEMBRE), 4050);
});

test('sin retiro, o con uno posterior o muy viejo, lo anotado suma', () => {
  const g = (fecha: string) => [{ fecha, centavos: 300, que: 'x', cambiado: '' }];
  const r = [{ id: 'r', fecha: '2026-10-10', centavos: 1000 }];
  assert.equal(repartir(r, g('2026-10-09')).size, 0);
  assert.equal(repartir(r, g('2026-10-10')).get('r'), 300);
  assert.equal(repartir(r, g('2026-11-10')).get('r'), 300);
  assert.equal(repartir(r, g('2026-11-11')).size, 0);
});

test('anotar, cambiar, borrar y saber qué falta en la copia', async () => {
  const { m, datos } = nuevo();
  await assert.rejects(m.anotar({ centavos: null, que: 'Pan', fecha: HOY }, HOY), /cuánto/);
  await assert.rejects(m.anotar({ centavos: 1, que: ' ', fecha: HOY }, HOY), /en qué/);
  await assert.rejects(m.anotar({ centavos: 1, que: 'Pan', fecha: '2026-12-28' }, HOY), /futura/);
  await m.anotar({ centavos: 150, que: 'Pan', fecha: HOY }, HOY);
  const [v] = m.movimientos(MES);
  assert.deepEqual([v.titulo, v.medio, v.gastoCentavos], ['Pan', 'Efectivo', 150]);
  assert.equal(m.yo().sinCopia, 1);
  await m.copiaHecha(new Date().toISOString());
  assert.equal(m.yo().sinCopia, 0);
  await new Promise((si) => setTimeout(si, 5));
  await m.anotar({ centavos: 175, que: 'Pan', fecha: HOY }, HOY, v.id);
  assert.deepEqual([m.movimientos(MES).map((x) => x.centavos), m.yo().sinCopia], [[175], 1]);
  await m.desconectar();
  assert.equal(Object.keys(datos().manuales!).length, 1, 'desconectar Gmail no los toca');
  await m.borrarAnotado(v.id);
  assert.equal(m.movimientos(MES).length, 0);
});

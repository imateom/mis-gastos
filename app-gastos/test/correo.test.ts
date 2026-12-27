import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Totales } from '../../lector-avisos/src/reportes.ts';
import { datosDeEjemplo } from '../nucleo/ejemplo.ts';
import { Motor, type Datos } from '../nucleo/motor.ts';
import { tramo } from '../nucleo/fechas.ts';

const HOY = '2026-12-27';
function nuevo() {
  let d: Datos = datosDeEjemplo(HOY), falla: Error | null = null;
  const pedidos: { a: string; f: string[]; t: Totales[]; probar?: boolean }[] = [];
  const m = new Motor(d, async (x) => { d = x; }, async () => ({ cursor: 'x', faltan: false }), async (x, f, t, probar) => { if (falla) throw falla; pedidos.push({ a: x.direccion, f, t, probar }); });
  return { m, pedidos, datos: () => d, fallar: (e: Error | null) => { falla = e; } };
}

test('manda los totales del período en curso y del anterior, iguales a los reportes', async () => {
  const { m, pedidos, datos } = nuevo();
  await m.actualizarCorreo(HOY);
  assert.equal(pedidos.length, 0, 'apagado no manda nada');
  await m.elegirCorreo(['semanal', 'mensual'], HOY);
  assert.deepEqual(datos().correo, ['semanal', 'mensual']);
  assert.deepEqual(pedidos[0].t.map((x) => [x.frecuencia, x.desde, x.hasta]), [['semanal', '2026-12-21', '2026-12-27'], ['semanal', '2026-12-14', '2026-12-20'], ['mensual', '2026-12-01', '2026-12-31'], ['mensual', '2026-11-01', '2026-11-30']]);
  const mes = m.reporte('mes', tramo('mes', HOY), HOY), nov = m.reporte('mes', tramo('mes', '2026-11-01'), HOY);
  assert.equal(pedidos[0].t[2].gasto, mes.gasto);
  assert.equal(pedidos[0].t[2].gastoAnterior, nov.gasto, 'se compara con el mes anterior completo');
  assert.equal(pedidos[0].t[2].comercios.length, 5);

  await m.actualizarCorreo(HOY);
  await m.actualizarCorreo(HOY);
  assert.equal(pedidos.length, 2, 'lo mismo no se manda dos veces');
  await m.anotar({ centavos: 500, que: 'Pan', fecha: HOY }, HOY);
  await m.actualizarCorreo(HOY);
  assert.equal(pedidos.length, 3);
  await m.probarCorreo(HOY);
  assert.equal(pedidos[3].probar, true);
});

test('un fallo del correo no estorba y desconectar lo apaga', async () => {
  const { m, pedidos, datos, fallar } = nuevo();
  await m.elegirCorreo(['anual'], HOY);
  fallar(Object.assign(new Error('actualiza el programa'), { codigo: 'version' }));
  await m.actualizarCorreo(HOY);
  assert.equal(m.yo().fallaCorreo, 'actualiza el programa');
  await assert.rejects(m.elegirCorreo(['mensual'], HOY), /actualiza/);
  assert.deepEqual(datos().correo, ['anual'], 'si no se pudo, sigue como estaba');
  fallar(Object.assign(new Error('sin internet'), { codigo: 'google' }));
  await assert.rejects(m.desconectar(), /sin internet/, 'no se deja un reporte encendido sin avisar');
  assert.equal(m.yo().gmail.conectado, true);
  fallar(null);
  await m.desconectar();
  assert.deepEqual([pedidos.at(-1)!.f, datos().correo, m.yo().gmail.conectado], [[], [], false]);
});

test('al cambiar de programa se apaga el anterior', async () => {
  const { m, pedidos } = nuevo();
  await m.elegirCorreo(['mensual'], HOY);
  await m.conectar({ direccion: 'otra', clave: 'c' });
  assert.deepEqual([pedidos.at(-1)!.a, pedidos.at(-1)!.f], ['demostracion', []]);
});

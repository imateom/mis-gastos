import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { datosDeEjemplo } from '../nucleo/ejemplo.ts';
import { hacerExcel, libroDeReporte } from '../nucleo/excel.ts';
import { tramo } from '../nucleo/fechas.ts';
import { Motor } from '../nucleo/motor.ts';

const HOY = '2026-12-27', T = tramo('trimestre', HOY);
/** Saca los archivos del zip leyendo sus cabeceras locales. */
function abrirZip(b: Uint8Array): Record<string, string> {
  const v = new DataView(b.buffer), r: Record<string, string> = {};
  for (let i = 0; v.getUint32(i, true) === 0x04034b50;) {
    const metodo = v.getUint16(i + 8, true), largo = v.getUint32(i + 18, true), n = v.getUint16(i + 26, true), datos = b.subarray(i + 30 + n, i + 30 + n + largo);
    r[new TextDecoder().decode(b.subarray(i + 30, i + 30 + n))] = new TextDecoder().decode(metodo === 8 ? inflateRawSync(datos) : datos);
    i += 30 + n + largo;
  }
  return r;
}

test('el Excel trae los mismos números que el reporte', async () => {
  const m = new Motor(datosDeEjemplo(HOY), async () => {}, async () => ({ cursor: '', faltan: false }));
  const r = m.reporte('trimestre', T, HOY), l = m.movimientos(T), libro = libroDeReporte('trimestre', T, r, l);
  assert.equal(libro.archivo, 'mis-gastos-oct-a-dic-2026.xlsx');
  assert.deepEqual(libro.hojas.map((h) => h.nombre), ['Resumen', 'Movimientos', 'Por mes']);
  const f = abrirZip(await hacerExcel(libro));
  assert.ok(f['xl/worksheets/sheet1.xml'].includes(`<v>${r.gasto / 100}</v>`));
  assert.ok(f['xl/worksheets/sheet2.xml'].includes(`<f>SUBTOTAL(109,D2:D${l.length + 1})</f><v>${r.gasto / 100}</v>`));
  assert.equal(libro.hojas[1].filas.length, l.length + 2);
});

test('un nombre raro no rompe el archivo ni se ejecuta como fórmula', async () => {
  const f = abrirZip(await hacerExcel({ archivo: 'x', hojas: [{ nombre: 'A', anchos: [10], filas: [[{ v: '=1+1 <b> & "x"\u0007 ñ 🍞' }]] }] }));
  assert.ok(f['xl/worksheets/sheet1.xml'].includes('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt; &amp; &quot;x&quot; ñ 🍞</t>'));
});

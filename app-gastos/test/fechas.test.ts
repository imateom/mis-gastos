import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anterior, esFecha, hoyEcuador, tramo, vecino } from '../nucleo/fechas.ts';

test('periodos', () => {
  assert.deepEqual(tramo('mes', '2028-02-10'), { desde: '2028-02-01', hasta: '2028-02-29' });
  assert.deepEqual(tramo('trimestre', '2026-12-27'), { desde: '2026-10-01', hasta: '2026-12-31' });
  assert.deepEqual(tramo('anio', '2026-05-05'), { desde: '2026-01-01', hasta: '2026-12-31' });
  assert.deepEqual(tramo('semana', '2026-12-27'), { desde: '2026-12-21', hasta: '2026-12-27' });
  assert.deepEqual(vecino('semana', tramo('semana', '2026-12-28'), -1), { desde: '2026-12-21', hasta: '2026-12-27' });
  assert.deepEqual(vecino('mes', tramo('mes', '2026-12-05'), 1), { desde: '2027-01-01', hasta: '2027-01-31' });
  assert.deepEqual(vecino('trimestre', tramo('trimestre', '2026-02-01'), -1), { desde: '2025-10-01', hasta: '2025-12-31' });
  assert.deepEqual(vecino('rango', { desde: '2026-12-10', hasta: '2026-12-19' }, -1), { desde: '2026-11-30', hasta: '2026-12-09' });
});
test('un mes sin terminar se compara con los mismos días', () => {
  assert.deepEqual(anterior('mes', tramo('mes', '2026-12-10'), '2026-12-10'), { desde: '2026-11-01', hasta: '2026-11-10' });
  assert.deepEqual(anterior('mes', tramo('mes', '2026-03-31'), '2026-03-30'), { desde: '2026-02-01', hasta: '2026-02-28' });
  assert.deepEqual(anterior('mes', tramo('mes', '2026-10-10'), '2026-12-10'), { desde: '2026-09-01', hasta: '2026-09-30' });
});
test('hora de Ecuador y fechas falsas', () => {
  assert.equal(hoyEcuador(Date.parse('2026-12-27T03:00:00Z')), '2026-12-26');
  assert.ok(!esFecha('2026-02-30') && !esFecha('hoy') && esFecha('2028-02-29'));
});

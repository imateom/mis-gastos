import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acumulado, breve, niveles } from '../nucleo/mapa.ts';
import { rubro } from '../nucleo/rubro.ts';
import type { Barra } from '../nucleo/tipos.ts';

test('el ícono sale del nombre, y la transferencia no se adivina', () => {
  const r = (titulo: string, tipo: Parameters<typeof rubro>[0]['tipo'] = 'compra', flujo: Parameters<typeof rubro>[0]['flujo'] = 'salida') => rubro({ titulo, tipo, flujo });
  assert.deepEqual(['Uber Eats', 'Uber Trip', 'Panadería Sol', 'Pan', 'Pantalones Uno', 'PEDIDOSYA FOOD', 'Dlc Viajes Rides', 'Supermercado El Valle', 'Farmacia San Blas', 'Gasolinera Del Norte'].map((x) => r(x)),
    ['comida', 'transporte', 'pan', 'pan', 'compra', 'comida', 'transporte', 'super', 'salud', 'auto']);
  assert.equal(r('Pan', 'efectivo'), 'pan');
  assert.equal(r('Farmacia Uno', 'transferencia'), 'persona');
  assert.equal(r('Entre mis cuentas', 'transferencia', 'interno'), 'propio');
  assert.equal(r('Pago de tarjeta', 'pago_tarjeta', 'interno'), 'tarjeta');
  assert.equal(r('Retiro en cajero', 'retiro'), 'cajero');
  assert.equal(r('Algo', 'pago_servicio'), 'servicio');
});

test('calendario y curva', () => {
  const b = (...l: number[]): Barra[] => l.map((centavos, i) => ({ desde: `2026-12-0${i + 1}`, hasta: `2026-12-0${i + 1}`, centavos }));
  assert.deepEqual(acumulado(b(100, 0, 50, 10), '2026-12-03'), [100, 100, 150]);
  assert.deepEqual(niveles(b(0, 100, 200, 300, 1500000)), [0, 1, 2, 3, 4]);
  assert.deepEqual(niveles(b(500, 500, 0)), [1, 1, 0]);
  assert.deepEqual(niveles(b(0, 0)), [0, 0]);
  assert.deepEqual([40, 2349, 94000, 123400, 994000, 996000, 1545000].map(breve), ['', '23', '940', '1,2k', '9,9k', '10k', '15k']);
});

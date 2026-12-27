import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leer, type Movimiento } from '../../lector-avisos/src/lector.ts';
import * as ej from '../../lector-avisos/test/ejemplos.ts';
import { vistas } from '../nucleo/reporte.ts';
import { cuentasConocidas, ruta } from '../nucleo/ruta.ts';

const mov = (a: { de: string; asunto: string; texto: string }): Movimiento => { const l = leer(a); assert.equal(l.clase, 'movimiento'); return (l as { movimiento: Movimiento }).movimiento; };
const corta = (avisos: Movimiento[], otros: Movimiento[] = []) => ruta(avisos, cuentasConocidas([...avisos, ...otros]))?.corta;
const ja = mov(ej.jaPagos), faster = mov(ej.jepFaster), servicio = mov(ej.jepServicio);

test('de Jardín Azuayo a JEP, con los dos avisos o con uno solo', () => {
  assert.equal(corta([ja, faster]), 'JA → JEP');
  assert.equal(corta([faster, ja]), 'JA → JEP');
  assert.equal(corta([ja], [servicio]), 'JA → JEP', 'la cuenta de JEP se conoce por otro aviso');
  assert.equal(corta([faster], [mov(ej.jaRetiro)]), 'JA → JEP');
  assert.equal(corta([ja]), 'JA → ·1111', 'sin saber el banco se ve el número');
  assert.equal(corta([faster]), '·3303 → JEP', 'no se adivina el origen');
});

test('otras rutas entre lo propio', () => {
  assert.equal(corta([mov(ej.picT1)]), 'Pichincha → JA');
  assert.equal(corta([mov(ej.jepTransferencia(ej.YO, ej.YO))]), 'JEP ·1111 → JEP ·2222', 'en el mismo banco hacen falta los números');
  assert.equal(corta([mov(ej.picTarjeta)]), 'Pichincha → Diners');
  assert.equal(corta([mov(ej.picTarjeta), mov(ej.titPago)]), 'Pichincha → Titanium', 'manda la tarjeta que confirmó el pago');
  assert.equal(corta([mov(ej.titPago)]), undefined);
  assert.equal(corta([mov(ej.jepFast)]), undefined);
});

test('si dos bancos encajan igual, no se adivina', () => {
  const otra = { ...servicio, entidad: 'pichincha' as const };
  assert.equal(corta([ja], [servicio, otra]), 'JA → ·1111');
  assert.equal(corta([ja], [{ ...servicio, cuenta: '99XX1111' }]), 'JA → ·1111', 'el final coincide, pero el inicio no');
});

test('la cuenta de otra persona que termina igual no dice el banco de la mía', () => {
  const a = { ...ja, destino: { ...ja.destino!, cuenta: '55XXXXXX22' } };
  const ajena = { ...mov(ej.jepTransferencia(ej.YO, 'RUIZ SOTO LUIS')), destino: { nombre: 'RUIZ SOTO LUIS', cuenta: 'XXXX2222', entidad: 'JEP' } };
  assert.equal(corta([a], [ajena]), 'JA → ·22');
  assert.equal(corta([a], [{ ...ajena, destino: { ...ajena.destino, nombre: 'Ana Perez L' } }]), 'JA → JEP');
});

test('solo lo propio lleva ruta, también si la persona lo corrigió', () => {
  const l = [{ ...ja, id: 'a' }, { ...faster, id: 'b' }], t = { desde: '', hasta: '9' };
  const ver = (nombre: string, c: ['a', 'interno' | 'salida'][] = []) => vistas(l, { nombres: [nombre], cuentasPropias: ['3303'] }, new Map(c), t)[0];
  assert.deepEqual(ver(ej.YO).ruta, { corta: 'JA → JEP', de: 'Jardín Azuayo ·3303', a: 'JEP ·1111', aNombreDe: ej.YO });
  assert.equal(ver(ej.YO, [['a', 'salida']]).ruta, null);
  assert.equal(ver('Otra Persona').ruta, null);
  assert.equal(ver('Otra Persona', [['a', 'interno']]).ruta?.corta, 'JA → JEP');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ej from '../../lector-avisos/test/ejemplos.ts';
import { REMITENTES } from '../../lector-avisos/src/lector.ts';
import { procesarAviso } from '../../lector-avisos/src/aviso.ts';
import { FaltaPermiso, leerGmail } from '../nucleo/gmail.ts';
import { Motor, PERSONA, datosNuevos, type Datos } from '../nucleo/motor.ts';

const guion = readFileSync(new URL('../../lector-avisos/gmail/Codigo.gs', import.meta.url), 'utf8');
const b64 = (b: Uint8Array | string) => Buffer.from(b as string).toString('base64url');
const correo = (i: number, a: { de: string; asunto: string; texto: string }, x: { juego?: string; dmarc?: string } = {}) => {
  const html = a.texto.startsWith('<'), datos = x.juego ? Buffer.from(a.texto, 'latin1') : Buffer.from(a.texto);
  return { id: `m${i}`, internalDate: String(1_797_000_000_000 + i * 60_000), payload: {
    mimeType: 'multipart/mixed', headers: [{ name: 'From', value: `Banco <${a.de}>` }, { name: 'Subject', value: `=?UTF-8?B?${Buffer.from(a.asunto).toString('base64')}?=` },
      { name: 'Authentication-Results', value: `mx.google.com;\r\n  dmarc=${x.dmarc ?? 'pass'}` }, { name: 'Authentication-Results', value: 'mx.google.com; dmarc=pass' }],
    parts: [{ mimeType: 'application/pdf', filename: 'x.pdf', body: {} }, { mimeType: 'multipart/alternative', parts: [{ mimeType: html ? 'text/html' : 'text/plain', filename: '', headers: [{ name: 'Content-Type', value: `text/x; charset="${x.juego ?? 'UTF-8'}"` }], body: { data: b64(datos) } }] }],
  } };
};
function google(buzon: ReturnType<typeof correo>[], falla: (n: number, ruta: string) => Response | null = () => null) {
  const rutas: string[] = [];
  const pedir = (async (u: string, o: RequestInit) => {
    const url = new URL(u); rutas.push(url.pathname + url.search);
    assert.equal(url.host, 'gmail.googleapis.com'); assert.equal((o.headers as Record<string, string>).authorization, 'Bearer P');
    const f = falla(rutas.length, url.pathname); if (f) return f;
    const id = url.pathname.match(/messages\/(.+)$/)?.[1];
    if (id) return Response.json(buzon.find((m) => m.id === id));
    const i = Number(url.searchParams.get('pageToken') ?? 0), l = [...buzon].reverse();
    return Response.json({ messages: l.slice(i, i + 50).map(({ id }) => ({ id })), ...(l.length > i + 50 ? { nextPageToken: String(i + 50) } : {}) });
  }) as unknown as typeof fetch;
  return { pedir, rutas };
}
const sinEspera = async () => {};

test('pide a Gmail lo mismo que el programa que ya usa la app', async () => {
  const lista = (n: string) => [...guion.match(new RegExp(`var ${n} = \\[([\\s\\S]*?)\\];`))![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(Object.keys(REMITENTES).sort(), lista('REMITENTES').sort());
  const g = google([]);
  await leerGmail('P', null, '2026-12-01', g.pedir);
  const q = new URLSearchParams(g.rutas[0].split('?')[1]).get('q')!;
  for (const s of [...lista('SIN_CODIGOS'), ...lista('SIN_MOVIMIENTO')]) assert.ok(q.includes(`-subject:"${s}"`), s);
  assert.ok(q.includes(`after:${Date.parse('2026-12-01T05:00:00Z') / 1000}`));
});

test('lee los avisos en orden, por partes y sin repetir', async () => {
  const buzon = Array.from({ length: 95 }, (_, i) => correo(i, i === 7 ? { de: 'otro@ejemplo.com', asunto: 'x', texto: 'x' } : ej.dinersCompra));
  const g = google(buzon);
  let c: string | null = null, total: string[] = [], vueltas = 0;
  for (;;) { const r = await leerGmail('P', c, '2026-01-01', g.pedir); total.push(...r.avisos.map((a) => a.id)); c = r.cursor; vueltas++; if (!r.faltan) break; }
  assert.equal(vueltas, 3); assert.equal(total.length, 94); assert.equal(new Set(total).size, 94);
  assert.deepEqual(total.slice(0, 3), ['m0', 'm1', 'm2'], 'del más antiguo al más nuevo');
  buzon.push(correo(96, ej.jaPagos));
  assert.deepEqual((await leerGmail('P', c, null, g.pedir)).avisos.map((a) => a.id), ['m96']);
});

test('letras, asunto y firma del correo', async () => {
  const { avisos } = await leerGmail('P', null, null, google([correo(1, { de: ej.jaPagos.de, asunto: 'Transacción de señal', texto: '<p>Señor año</p>' }, { juego: 'iso-8859-1', dmarc: 'fail' })]).pedir);
  assert.equal(avisos[0].asunto, 'Transacción de señal'); assert.equal(avisos[0].html, '<p>Señor año</p>');
  assert.match(avisos[0].autenticacion, /^mx\.google\.com; dmarc=fail$/, 'vale la anotación de arriba');
});

test('fallas de Google: espera, pide permiso otra vez o lo dice claro', async () => {
  const buzon = [correo(1, ej.dinersCompra)], error = (s: number, m: string) => new Response(JSON.stringify({ error: { message: m } }), { status: s });
  const g = google(buzon, (n) => (n === 1 ? error(429, 'x') : n === 3 ? error(403, 'rateLimitExceeded') : null));
  assert.equal((await leerGmail('P', null, null, g.pedir, sinEspera)).avisos.length, 1);
  await assert.rejects(leerGmail('P', null, null, google(buzon, () => error(401, 'x')).pedir, sinEspera), FaltaPermiso);
  await assert.rejects(leerGmail('P', null, null, google(buzon, () => error(403, 'SERVICE_DISABLED')).pedir, sinEspera), /activar la API/);
  await assert.rejects(leerGmail('P', null, null, google(buzon, () => error(403, 'Insufficient Permission')).pedir, sinEspera), /casilla/);
  await assert.rejects(leerGmail('P', null, null, (async () => { throw new TypeError('x'); }) as typeof fetch, sinEspera), /conexión/);
});

test('pasar del programa al botón no duplica movimientos y apaga el reporte por correo', async () => {
  const g = google([correo(1, ej.dinersCompra), correo(2, ej.jaPagos)]);
  let datos: Datos = datosNuevos(ej.YO); const apagados: unknown[] = [];
  const m = new Motor(datos, async (d) => { datos = structuredClone(d); }, async (_f, c, desde, almacen) => {
    const r = await leerGmail('P', c, desde, g.pedir);
    for (const a of r.avisos) await procesarAviso(a, PERSONA, almacen);
    return r;
  }, async (f, frecuencias) => { apagados.push([f.direccion, frecuencias]); });
  await m.conectar({ direccion: 'd', clave: 'c' }, '2026-01-01');
  await m.elegirCorreo(['mensual'], '2026-12-27');
  assert.equal(m.yo().gmail.google, null);
  const antes = Object.keys(datos.movimientos); assert.equal(antes.length, 2);
  await m.conectar({ google: 'a@ejemplo.com' }, '2026-01-01');
  assert.deepEqual(Object.keys(datos.movimientos), antes);
  assert.deepEqual(apagados.at(-1), ['d', []]);
  assert.deepEqual([m.yo().gmail.google, m.yo().correo], ['a@ejemplo.com', []]);
  await assert.rejects(m.elegirCorreo(['mensual']), /programa de Gmail/);
  await m.actualizarCorreo(); assert.equal(apagados.length, 2);
  await m.desconectar(); assert.equal(m.yo().gmail.conectado, false);
});

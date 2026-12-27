import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { autenticidad, procesarAviso, type Almacen, type AvisoGmail } from '../src/aviso.ts';
import { ErrorAlRecoger, recoger } from '../src/recoger.ts';
import { programarReportes, type Frecuencia, type Totales } from '../src/reportes.ts';
import { REMITENTES, type Movimiento } from '../src/lector.ts';
import { jepCompraHtml, picCodigo } from './ejemplos.ts';

const PASA = 'mx.google.com;\r\n       dkim=pass header.i=@coopjep.fin.ec header.s=x header.b=y;\r\n       dmarc=pass (p=REJECT) header.from=coopjep.fin.ec';
const correo = (ar: string | null, de = 'TarjetasJEP <tarjetasjep@coopjep.fin.ec>', id = '<1@x>') =>
  `Delivered-To: ana@example.com\r\n${ar ? `Authentication-Results: ${ar}\r\n` : ''}From: ${de}\r\nSubject: LA COOPERATIVA JEP LE INFORMA\r\nMessage-ID: ${id}\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(jepCompraHtml).toString('base64')}\r\n`;

function memoria() {
  const movs = new Map<string, Movimiento>(), revisar: unknown[] = [];
  const a: Almacen = {
    guardarMovimiento: async (p, h, m) => { const k = `${p}|${h}`; if (movs.has(k)) return false; movs.set(k, m); return true; },
    guardarPorRevisar: async (p, h, d) => { revisar.push({ p, h, ...d }); },
  };
  return { a, movs, revisar };
}

test('autenticidad según la anotación de Gmail', () => {
  const jep = 'tarjetasjep@coopjep.fin.ec';
  for (const [anotacion, esperado] of [
    ['mx.google.com; dkim=pass header.i=@coopjep.fin.ec; dmarc=pass (p=REJECT)', 'ok'],
    ['mx.google.com; dkim=pass header.i=@otro.ec; dmarc=fail', 'fallo'],
    ['mx.google.com; dkim=pass header.i=@coopjep.fin.ec', 'ok'],
    ['mx.google.com; dkim=pass header.i=@otro.ec; spf=pass', 'desconocida'],
    ['falso.ec; dmarc=pass', 'desconocida'],
    ['', 'desconocida'],
  ]) assert.equal(autenticidad(anotacion, jep), esperado, anotacion);
});

type Correo = { id: string; fecha: number; crudo: string };
const DIRECCION = 'https://script.google.com/macros/s/AKf-prueba_1/exec';

/** Lo que Gmail entrega con format=full: cabeceras y partes ya decodificadas, en bytes o en base64. */
function abrir(crudo: string, comoTexto: boolean): object {
  const [cab, ...resto] = crudo.split('\r\n\r\n');
  const cuerpo = resto.join('\r\n\r\n');
  const headers = cab.replace(/\r\n[ \t]+/g, ' ').split('\r\n').map((l) => ({ name: l.split(':')[0], value: l.slice(l.indexOf(':') + 1).trim() }));
  const tipo = headers.find((h) => h.name === 'Content-Type')!.value;
  const limite = tipo.match(/boundary="([^"]+)"/)?.[1];
  if (limite) return { mimeType: tipo.split(';')[0], headers, body: {}, parts: cuerpo.split(`--${limite}`).slice(1, -1).map((p) => abrir(p.replace(/^\r\n|\r\n$/g, ''), comoTexto)) };
  const b = Buffer.from(cuerpo, 'base64');
  const filename = tipo.match(/name="([^"]+)"/)?.[1] ?? '';
  return { mimeType: tipo.split(';')[0], filename, headers, body: filename ? { attachmentId: 'x' } : { data: comoTexto ? b.toString('base64url') : [...new Int8Array(b)] } };
}

/** Ejecuta Codigo.gs con un Google simulado. */
function google(correos: Correo[], comoTexto = false) {
  const props = new Map<string, string>();
  const g = { props, consultas: [] as string[], lecturas: 0, frenos: 0, esperas: 0, registro: [] as string[], hoy: '2026-12-27', buzon: [] as { labelIds: string[]; raw: string }[], relojes: [] as string[], pedidos: [] as [string, RequestInit][] };
  const ctx = vm.createContext({
    console: { log: (s: string) => g.registro.push(s), error() {} },
    Gmail: { Users: { getProfile: () => ({ emailAddress: 'ana@example.com' }), Messages: {
      insert: (m: { labelIds: string[]; raw: string }, yo: string) => { assert.equal(yo, 'me'); g.buzon.push(m); },
      list: (_: string, o: { q: string; pageToken?: string }) => {
        g.consultas.push(o.q);
        const desde = Number(o.q.match(/after:(\d+)/)![1]) * 1000;
        const l = correos.filter((c) => c.fecha >= desde).sort((x, y) => y.fecha - x.fecha).map((c) => ({ id: c.id }));
        const n = Number(o.pageToken ?? 0); // páginas de 7
        return { messages: l.slice(n, n + 7), nextPageToken: n + 7 < l.length ? String(n + 7) : undefined };
      },
      get: (_: string, id: string) => {
        g.lecturas++;
        if (g.frenos > 0) { g.frenos--; throw new Error('User-rate limit exceeded'); }
        const c = correos.find((x) => x.id === id)!;
        return { internalDate: String(c.fecha), payload: abrir(c.crudo, comoTexto) };
      } } } },
    Utilities: {
      base64DecodeWebSafe: (s: string) => [...Buffer.from(s, 'base64url')],
      base64Decode: (s: string) => [...Buffer.from(s, 'base64')],
      newBlob: (b: number[]) => ({ getDataAsString: (l: string) => new TextDecoder(l).decode(Uint8Array.from(b)) }),
      sleep: () => { g.esperas++; },
      getUuid: () => crypto.randomUUID(),
      formatDate: (_: Date, zona: string) => { assert.equal(zona, 'America/Guayaquil'); return g.hoy; },
      Charset: { UTF_8: 'utf8' },
      base64Encode: (s: string, l: 'utf8') => Buffer.from(s, l).toString('base64'),
      base64EncodeWebSafe: (s: string, l: 'utf8') => Buffer.from(s, l).toString('base64url'),
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => { assert.ok(Buffer.byteLength(v) < 9000); props.set(k, v); },
      deleteProperty: (k: string) => props.delete(k), getKeys: () => [...props.keys()] }) },
    ScriptApp: {
      AuthMode: { FULL: 'full' }, requireAllScopes: (m: string) => assert.equal(m, 'full'),
      getProjectTriggers: () => g.relojes.map((f) => ({ getHandlerFunction: () => f })),
      deleteTrigger: (t: { getHandlerFunction(): string }) => { g.relojes = g.relojes.filter((f) => f !== t.getHandlerFunction()); },
      newTrigger: (f: string) => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => g.relojes.push(f) }) }) }) }),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s: string) => ({ setMimeType: () => s }) },
  });
  vm.runInContext(readFileSync(new URL('../gmail/Codigo.gs', import.meta.url), 'utf8'), ctx);
  const pedir = (async (u: string, o: RequestInit) => {
    g.pedidos.push([u, o]);
    ctx.cuerpo = o.body;
    return new Response(vm.runInContext('doPost({ postData: { contents: cuerpo } })', ctx));
  }) as typeof fetch;
  return Object.assign(g, {
    programa: (f: Frecuencia[], t: Totales[] = [], probar = false) => programarReportes({ direccion: DIRECCION, clave: props.get('CLAVE') ?? '' }, f, t, probar, pedir),
    corre: (f: string) => vm.runInContext(`${f}()`, ctx),
    recoge: (cursor: string | null, desde: string | null = null, clave = props.get('CLAVE') ?? '', direccion = DIRECCION) => recoger({ direccion, clave }, cursor, desde, pedir),
  });
}
const hace = (h: number) => Date.now() - h * 3600_000;
const ids = (r: { avisos: AvisoGmail[] }) => r.avisos.map((a) => a.id);
const falla = (codigo: string) => (e: unknown) => e instanceof ErrorAlRecoger && e.codigo === codigo;

for (const comoTexto of [false, true]) test(`recoger: todo en orden, por partes y sin repetir (${comoTexto ? 'texto' : 'bytes'})`, async () => {
  const lista: Correo[] = Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, fecha: hace(700 - i * 6), crudo: correo(PASA) })).reverse();
  lista.push({ id: 'falso', fecha: hace(15), crudo: correo(PASA, 'tarjetasjep@coopjep.fin.ec.falso.com') });
  const g = google(lista, comoTexto);
  g.corre('preparar');
  const { a, movs } = memoria();
  let cursor: string | null = null, faltan = true, vueltas = 0;
  const recibidos: string[] = [];
  while (faltan) {
    const r = await g.recoge(cursor);
    recibidos.push(...ids(r));
    for (const x of r.avisos) assert.equal(await procesarAviso(x, 'ana', a), 'guardado');
    ({ cursor, faltan } = r);
    vueltas++;
  }
  assert.deepEqual(recibidos, Array.from({ length: 100 }, (_, i) => `m${i}`));
  assert.equal(vueltas, 3);
  assert.deepEqual([...movs.values()][0], [...movs.values()][99]);
  assert.equal([...movs.values()][0].centavos, 1234);

  assert.deepEqual(ids(await g.recoge(cursor)), []);
  // Uno nuevo y otro que apareció tarde, con fecha anterior al último.
  lista.push({ id: 'nuevo', fecha: hace(1), crudo: correo(PASA) }, { id: 'tarde', fecha: hace(20), crudo: correo(PASA) });
  const r = await g.recoge(cursor);
  assert.deepEqual(ids(r), ['tarde', 'nuevo']);
  // Si la app no guardó el cursor, los mismos avisos vuelven a llegar y no se guardan dos veces.
  const otra = await g.recoge(cursor);
  assert.deepEqual(ids(otra), ['tarde', 'nuevo']);
  assert.equal(await procesarAviso(r.avisos[0], 'ana', a), 'guardado');
  assert.equal(await procesarAviso(otra.avisos[0], 'ana', a), 'repetido');
  assert.ok(Object.keys(JSON.parse(r.cursor).vistos).length < 20);
});

test('recoger: empezar de cero en otra fecha, y tras meses sin abrir la app', async () => {
  const lista = [{ id: 'a', fecha: hace(24 * 90), crudo: correo(PASA) }];
  const g = google(lista);
  g.corre('preparar');
  assert.deepEqual(ids(await g.recoge(null)), []);
  const { cursor, ...r } = await g.recoge(null, new Date(hace(24 * 95)).toISOString().slice(0, 10));
  assert.deepEqual(ids(r), ['a']);
  lista.push({ id: 'b', fecha: hace(24 * 60), crudo: correo(PASA) });
  assert.deepEqual(ids(await g.recoge(cursor)), ['b']);
  await assert.rejects(g.recoge(null, 'ayer'), falla('google'));
});

test('avisos con imágenes, letras antiguas y asunto cifrado llegan como texto', async () => {
  const parte = (tipo: string, b: Buffer) => `Content-Type: ${tipo}\r\nContent-Transfer-Encoding: base64\r\n\r\n${b.toString('base64')}`;
  const html = Buffer.from('<p>Notificación</p>', 'latin1');
  const crudo = `Authentication-Results: ${PASA}\r\nFrom: banco@pichincha.com\r\nSubject: =?UTF-8?Q?COAC_Jard=C3=ADn?=\r\n =?UTF-8?B?${Buffer.from(' Azuayo').toString('base64')}?=\r\nContent-Type: multipart/mixed; boundary="Z"\r\n\r\n--Z\r\n${parte('text/html; name="adjunto.html"', Buffer.from('no'))}\r\n--Z\r\n${parte('text/html; charset=iso-8859-1', html)}\r\n--Z\r\n${parte('image/png; name="logo.png"', Buffer.alloc(99999))}\r\n--Z--`;
  const g = google([{ id: 'a', fecha: hace(2), crudo }]);
  g.corre('preparar');
  const [a] = (await g.recoge(null)).avisos;
  assert.equal(a.asunto, 'COAC Jardín Azuayo');
  assert.equal(a.html, '<p>Notificación</p>');
  assert.equal(a.texto, '');
});

test('procesarAviso: sin confirmación de Gmail no se guarda nada', async () => {
  const { a, movs } = memoria();
  const aviso = { id: '1', de: 'tarjetasjep@coopjep.fin.ec', asunto: 'LA COOPERATIVA JEP LE INFORMA', html: jepCompraHtml, texto: '' };
  for (const autenticacion of ['', 'falso.ec; dmarc=pass', 'mx.google.com; dmarc=fail', 'mx.google.com; dkim=pass header.i=@otro.ec'])
    assert.equal(await procesarAviso({ ...aviso, autenticacion }, 'ana', a), 'no_autentico');
  assert.equal(movs.size, 0);
  assert.equal(await procesarAviso({ ...aviso, autenticacion: 'mx.google.com; dkim=pass header.i=@coopjep.fin.ec' }, 'ana', a), 'guardado');
});

test('procesarAviso: códigos, plantillas nuevas y personas separadas', async () => {
  const { a, movs, revisar } = memoria();
  const base = { id: '1', html: '', texto: '', autenticacion: 'mx.google.com; dmarc=pass' };
  assert.equal(await procesarAviso({ ...base, ...picCodigo }, 'ana', a), 'secreto');
  assert.equal(movs.size + revisar.length, 0);
  assert.equal(await procesarAviso({ ...base, de: 'banco@pichincha.com', asunto: 'Aviso', html: '<p>Dato privado</p>' }, 'ana', a), 'desconocido');
  assert.deepEqual(revisar, [{ p: 'ana', h: '1', de: 'banco@pichincha.com', asunto: 'Aviso' }]);
  const compra = { ...base, de: 'tarjetasjep@coopjep.fin.ec', asunto: 'x', html: jepCompraHtml };
  for (const p of ['ana', 'luis']) assert.equal(await procesarAviso(compra, p, a), 'guardado');
  assert.deepEqual([...movs.keys()], ['ana|1', 'luis|1']);
});

test('recoger: si Gmail frena las lecturas, espera y sigue', async () => {
  const g = google([{ id: 'a', fecha: hace(9), crudo: correo(PASA) }]);
  g.corre('preparar');
  g.frenos = 3;
  assert.deepEqual(ids(await g.recoge(null)), ['a']);
  assert.equal(g.esperas, 3);
  g.frenos = 99;
  await assert.rejects(g.recoge(null), falla('google'));
});

test('recoger: sin la clave correcta no se mira el correo', async () => {
  const g = google([{ id: 'a', fecha: hace(9), crudo: correo(PASA) }]);
  await assert.rejects(g.recoge(null), falla('clave')); // aún sin preparar
  g.corre('preparar');
  const vieja = g.props.get('CLAVE')!;
  assert.match(vieja, /^[0-9a-f]{64}$/);
  g.corre('cambiarClave');
  g.lecturas = 0; g.consultas.length = 0;
  for (const clave of [vieja, '', 'x']) await assert.rejects(g.recoge(null, null, clave), falla('clave'));
  assert.equal(g.lecturas + g.consultas.length, 0);
});

test('recoger: la clave solo va a Google, en el cuerpo, y el pedido no necesita permiso previo (CORS)', async () => {
  const g = google([]);
  g.corre('preparar');
  for (const d of ['http://script.google.com/macros/s/x/exec', 'https://script.google.com.falso.ec/macros/s/x/exec', 'https://falso.ec/?https://script.google.com/macros/s/x/exec', `${DIRECCION}?a=1`])
    await assert.rejects(g.recoge(null, null, 'x', d), falla('direccion'));
  assert.equal(g.pedidos.length, 0);
  await g.recoge(null);
  const [u, o] = g.pedidos[0];
  assert.equal(u, DIRECCION);
  assert.equal(o.redirect, 'follow');
  assert.deepEqual(o.headers, { 'content-type': 'text/plain;charset=utf-8' });
});

test('recoger: fallos de Google', async () => {
  const f = { direccion: DIRECCION, clave: 'x' };
  const da = (r: () => Response) => (async () => r()) as unknown as typeof fetch;
  await assert.rejects(recoger(f, null, null, da(() => new Response('<html>Error</html>'))), falla('google'));
  await assert.rejects(recoger(f, null, null, da(() => new Response('', { status: 500 }))), falla('google'));
  await assert.rejects(recoger(f, null, null, da(() => new Response('', { status: 404 }))), falla('direccion'));
  await assert.rejects(recoger(f, null, null, da(() => { throw new TypeError('Failed to fetch'); })), falla('google'));
  await assert.rejects(recoger(f, null, null, da(() => Object.defineProperty(new Response('<html>'), 'url', { value: 'https://accounts.google.com/x' }))), falla('direccion'));
});

test('lo que corre en el teléfono no usa nada de Node', () => {
  for (const f of ['aviso', 'recoger', 'reportes', 'lector', 'texto', 'conciliar']) {
    const s = readFileSync(new URL(`../src/${f}.ts`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /\bBuffer\b|\bcrypto\b|TextDecoder|node:|postal|AbortSignal\.timeout|new URL/, f);
    for (const m of s.matchAll(/^import (?!type).*from '\.\/(\w+)\.ts'/gm)) assert.ok(['lector', 'texto', 'recoger'].includes(m[1]), `${f} importa ${m[1]}`);
  }
});

test('preparar: cuenta, muestra la clave y excluye los códigos', () => {
  const g = google([{ id: 'a', fecha: hace(9), crudo: correo(PASA) }]);
  assert.deepEqual({ ...g.corre('preparar') }, { 'tarjetasjep@coopjep.fin.ec (dmarc=pass)': 1 });
  const clave = g.props.get('CLAVE')!;
  assert.ok(g.registro.join().includes(clave));
  g.corre('preparar');
  assert.equal(g.props.get('CLAVE'), clave);
  for (const de of Object.keys(REMITENTES)) assert.ok(g.consultas[0].includes(de), de);
  for (const s of ['código de seguridad', 'Ingreso con éxito', 'Inicio Sesión']) assert.ok(g.consultas[0].includes(`-subject:"${s}"`), s);
});

const totales = (frecuencia: Frecuencia, desde: string, hasta: string, mas: Partial<Totales> = {}): Totales => ({
  frecuencia, desde, hasta, gasto: 123456, gastoAnterior: 100000, tarjetas: 90000, efectivo: 2500, entreCuentas: 7000, pagosTarjeta: 8000, entradas: 200000, porRevisar: 2,
  comercios: [{ nombre: 'TIENDA & CIA', centavos: 40000 }],
  gastos: [{ fecha: hasta, nombre: 'CAFE UNO', centavos: 350 }, { fecha: desde, nombre: 'TIENDA & CIA', centavos: 40000 }], otrosGastos: 0, meses: [], ...mas });
function abrirReporte(m: { labelIds: string[]; raw: string }) {
  assert.deepEqual([...m.labelIds], ['INBOX', 'UNREAD']);
  const [cab, cuerpo] = Buffer.from(m.raw, 'base64url').toString().split('\r\n\r\n');
  return { cab, asunto: Buffer.from(cab.match(/Subject: =\?UTF-8\?B\?(.*)\?=/)![1], 'base64').toString(), html: Buffer.from(cuerpo, 'base64').toString() };
}
/** Hace pasar los días, con el reloj de cada mañana. */
function pasar(g: ReturnType<typeof google>, hasta: string) {
  while (g.hoy < hasta) {
    g.hoy = new Date(Date.parse(g.hoy) + 86400_000).toISOString().slice(0, 10);
    if (g.relojes.includes('dejarReportes')) g.corre('dejarReportes');
  }
}

test('reportes: cada frecuencia llega una vez, cuando cierra su período', async () => {
  const g = google([]);
  g.corre('preparar');
  await g.programa(['semanal', 'mensual', 'trimestral', 'anual'], [
    totales('semanal', '2026-12-21', '2026-12-27'), totales('mensual', '2026-12-01', '2026-12-31'),
    totales('trimestral', '2026-10-01', '2026-12-31'), totales('anual', '2026-01-01', '2026-12-31')]);
  assert.deepEqual(g.relojes, ['dejarReportes']);
  g.corre('dejarReportes');
  assert.equal(g.buzon.length, 0, 'nada antes de cerrar');
  pasar(g, '2026-12-28');
  assert.deepEqual(g.buzon.map((m) => abrirReporte(m).asunto), ['Mis gastos, semana del 21 de diciembre al 27 de diciembre']);
  pasar(g, '2027-01-03');
  assert.deepEqual(g.buzon.slice(1).map((m) => abrirReporte(m).asunto), ['Mis gastos, diciembre de 2026', 'Mis gastos, octubre a diciembre de 2026', 'Mis gastos, año 2026']);
  assert.deepEqual([...g.props.keys()].filter((k) => k.startsWith('REPORTE_')), [], 'lo entregado no se queda guardado');
  const { cab, html } = abrirReporte(g.buzon[1]);
  assert.match(cab, /^From: Mis gastos <ana@example\.com>\r\nTo: ana@example\.com\r\n/);
  for (const s of ['$1.234,56', '$234,56 más que en el período anterior', 'Incluye datos hasta el 27 de diciembre', 'TIENDA &amp; CIA', 'Hay 2 movimientos por revisar']) assert.ok(html.includes(s), s);
});

test('reportes: usa los últimos totales, avisa si no hay y recupera un día perdido', async () => {
  const g = google([]);
  g.corre('preparar');
  await g.programa(['semanal'], [totales('semanal', '2026-12-21', '2026-12-27')]);
  g.hoy = '2026-12-28';
  await g.programa(['semanal'], [totales('semanal', '2026-12-28', '2027-01-03'), totales('semanal', '2026-12-21', '2026-12-27', { gasto: 500, gastoAnterior: null, porRevisar: 0 })]);
  g.hoy = '2026-12-30'; // el reloj falló dos mañanas
  g.corre('dejarReportes');
  const { html } = abrirReporte(g.buzon[0]);
  assert.ok(html.includes('$5,00'));
  assert.doesNotMatch(html, /Incluye datos hasta|período anterior|por revisar/);
  g.hoy = '2027-01-11'; // no abrió la app en la semana del 4 al 10
  g.corre('dejarReportes');
  assert.equal(g.buzon.length, 2);
  assert.match(abrirReporte(g.buzon[1]).html, /No abriste la app/);
});

test('reportes: la prueba llega enseguida y apagarlos borra todo', async () => {
  const g = google([]);
  g.corre('preparar');
  await g.programa(['mensual'], [totales('mensual', '2026-12-01', '2026-12-31')], true);
  assert.equal(abrirReporte(g.buzon[0]).asunto, 'Prueba: Mis gastos, diciembre de 2026');
  await g.programa([]);
  assert.deepEqual([g.relojes, [...g.props.keys()]], [[], ['CLAVE']]);
});

test('reportes: sin clave no hacen nada, y no sirven para dejar un mensaje cualquiera', async () => {
  const g = google([]);
  await assert.rejects(g.programa(['mensual'], [totales('mensual', '2026-12-01', '2026-12-31')], true), falla('clave'));
  g.corre('preparar');
  const t = totales('mensual', '2026-12-01', '2026-12-31', { comercios: [{ nombre: '<a href="https://falso.ec/x">Entra aquí</a>', centavos: 1 }] });
  await g.programa(['mensual'], [t], true);
  assert.doesNotMatch(abrirReporte(g.buzon[0]).html, /<a|https?:|falso\.ec\//);
  for (const malo of [{ desde: 'Hola' }, { gasto: '<b>1</b>' as unknown as number }, { frecuencia: 'diaria' as Frecuencia }])
    await assert.rejects(g.programa(['mensual'], [{ ...t, ...malo }], true), falla('google'));
  assert.equal(g.buzon.length, 1);
});

test('reportes: un programa sin actualizar se reconoce sin leer el correo', async () => {
  const viejo = (async (_: string, o: RequestInit) => {
    const p = JSON.parse(String(o.body));
    assert.throws(() => JSON.parse(p.cursor));
    return new Response('{"error":"programa"}');
  }) as typeof fetch;
  await assert.rejects(programarReportes({ direccion: DIRECCION, clave: 'x' }, ['mensual'], [], false, viejo), falla('version'));
});

test('el programa solo pide leer, agregar a este buzón y correr con horario', () => {
  const m = JSON.parse(readFileSync(new URL('../gmail/appsscript.json', import.meta.url), 'utf8'));
  assert.deepEqual(m.oauthScopes.map((s: string) => s.split('/').pop()), ['gmail.readonly', 'gmail.insert', 'script.scriptapp']);
  assert.doesNotMatch(readFileSync(new URL('../gmail/Codigo.gs', import.meta.url), 'utf8'), /MailApp|GmailApp|\.send\(|\.trash\(|\.modify\(/);
});

test('reportes: semana y mes llevan cada gasto con su fecha; trimestre y año, meses y los más grandes', async () => {
  const g = google([]);
  g.corre('preparar');
  const ver = async (t: Totales) => { await g.programa([t.frecuencia], [t], true); return abrirReporte(g.buzon.at(-1)!).html; };
  const orden = (h: string, l: string[]) => { let i = -1; for (const s of l) { const j = h.indexOf(s, i + 1); assert.ok(j > i, s); i = j; } };
  orden(await ver(totales('semanal', '2026-12-21', '2026-12-27')), ['día por día', 'lunes 21 de diciembre', 'TIENDA &amp; CIA', '$400,00', 'domingo 27 de diciembre', 'CAFE UNO', '$3,50']);
  const anual = await ver(totales('anual', '2026-01-01', '2026-12-31', { otrosGastos: 80, meses: [{ desde: '2026-01-01', centavos: 700 }, { desde: '2026-02-01', centavos: 900 }],
    gastos: [{ fecha: '2026-02-03', nombre: 'CHICO', centavos: 100 }, { fecha: '2026-05-06', nombre: 'GRANDE', centavos: 9000 }] }));
  orden(anual, ['Mes por mes', 'enero', '$7,00', 'febrero', 'más grandes', '6 de mayo: GRANDE', '3 de febrero: CHICO', 'Hay 80 gastos más en la app']);
  // Una app anterior no manda la lista.
  const { gastos: _, meses: __, otrosGastos: ___, ...viejo } = totales('mensual', '2026-12-01', '2026-12-31');
  assert.doesNotMatch(await ver(viejo as Totales), /día por día|gastos más/);
});

test('reportes: una lista larga se guarda en partes, se reemplaza entera y se borra al entregarla', async () => {
  const g = google([]);
  g.corre('preparar');
  const lista = (n: number) => Array.from({ length: n }, (_, i) => ({ fecha: '2026-12-15', nombre: `Peñón número ${i} de la compañía ñandú`, centavos: 100 + i }));
  await g.programa(['mensual'], [totales('mensual', '2026-12-01', '2026-12-31', { gastos: lista(230) })]);
  const partes = () => [...g.props.keys()].filter((k) => k.startsWith('REPORTE_')).length;
  assert.ok(partes() > 2);
  pasar(g, '2027-01-01');
  const { html } = abrirReporte(g.buzon[0]);
  assert.ok(html.includes('Peñón número 199 ') && !html.includes('Peñón número 200 ') && html.includes('Hay 30 gastos más'));
  assert.equal(partes(), 0);
  await g.programa(['mensual'], [totales('mensual', '2027-01-01', '2027-01-31', { gastos: lista(200) })]);
  await g.programa(['mensual'], [totales('mensual', '2027-01-01', '2027-01-31')]);
  assert.equal(partes(), 1);
  // Lo que guardó la versión anterior, en un solo dato, también se entrega y se borra.
  const k = 'REPORTE_mensual_2027-01-01';
  g.props.set(k, g.props.get(`${k}_0`)!); g.props.delete(`${k}_0`);
  pasar(g, '2027-02-01');
  assert.ok(abrirReporte(g.buzon[1]).html.includes('CAFE UNO'));
  assert.equal(partes(), 0);
});

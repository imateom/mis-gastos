import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ej from '../../lector-avisos/test/ejemplos.ts';
import { procesarAviso, type AvisoGmail } from '../../lector-avisos/src/aviso.ts';
import { Cajon, ClaveIncorrecta, abrir, abrirCon, crearLlave, desenvolver, envolver, leerCopia, sellar } from '../nucleo/boveda.ts';
import { datosDeEjemplo } from '../nucleo/ejemplo.ts';
import { tramo } from '../nucleo/fechas.ts';
import { Motor, PERSONA, datosNuevos, type Datos, type Recoger } from '../nucleo/motor.ts';

const HOY = '2026-12-27', TRIMESTRE = tramo('trimestre', HOY);
const FUENTE = { direccion: 'https://script.google.com/macros/s/a/exec', clave: 'clave' };
let serie = 0;
const aviso = (a: { de: string; asunto: string; texto: string }, dmarc = 'pass'): AvisoGmail =>
  ({ id: `m${++serie}`, de: a.de, asunto: a.asunto, ...(a.texto.startsWith('<') ? { html: a.texto, texto: '' } : { html: '', texto: a.texto }), autenticacion: `mx.google.com; dmarc=${dmarc}` });
const compra = { de: 'tarjetasjep@coopjep.fin.ec', asunto: 'LA COOPERATIVA JEP LE INFORMA', texto: ej.jepCompraHtml };

/** Un Gmail simulado que entrega de tres en tres. */
function gmail(buzon: AvisoGmail[], antes: (i: number) => Promise<void> | void = () => {}) {
  const pedidos: (string | null)[] = [], desdes: (string | null)[] = [];
  const recoger: Recoger = async (_f, cursor, desde, almacen) => {
    pedidos.push(cursor); desdes.push(desde);
    const i = Number(cursor ?? 0);
    await antes(i);
    for (const a of buzon.slice(i, i + 3)) await procesarAviso(a, PERSONA, almacen);
    return { cursor: String(Math.min(i + 3, buzon.length)), faltan: i + 3 < buzon.length };
  };
  return { recoger, pedidos, desdes };
}
const nada: Recoger = async (_f, c) => ({ cursor: c ?? '', faltan: false });

test('traer más historial usa la misma conexión y conserva lo corregido', async () => {
  const buzon = [aviso(compra), aviso(ej.dinersCompra), aviso(ej.jaPagos), aviso(ej.picTarjeta)], g = gmail(buzon);
  let d: Datos = datosNuevos(ej.YO);
  const m = new Motor(d, async (x) => { d = structuredClone(x); }, g.recoger);
  await assert.rejects(m.masAtras('2025-01-01'), /conecta/);
  await m.conectar(FUENTE, '2026-09-01'); await m.revisar();
  const id = Object.keys(d.movimientos)[0], n = Object.keys(d.movimientos).length;
  await m.corregir(id, 'interno');
  await assert.rejects(m.masAtras('2026-10-01'), /Ya tienes/);
  await m.masAtras('2025-12-28'); await m.revisar();
  assert.equal(g.desdes.filter((x) => x === '2025-12-28').length, 1);
  assert.deepEqual([d.fuente, d.desde, d.correcciones[id], Object.keys(d.movimientos).length], [FUENTE, '2025-12-28', 'interno', n]);
  assert.equal(m.yo().gmail.desde, '2025-12-28');
});

test('del aviso del banco al reporte', async () => {
  const buzon = [aviso(compra), aviso(ej.dinersCompra), aviso(ej.jaPagos), aviso(ej.jepFaster), aviso(ej.picTarjeta), aviso(ej.titPago), aviso(ej.titCompra), aviso(ej.titAnula),
    aviso(ej.picCodigo), aviso(ej.dinersCompra, 'fail'), aviso({ de: ej.picT1.de, asunto: 'Algo nuevo', texto: 'Plantilla que no existe' })];
  let falla = true, guardado: Datos | null = null;
  const g = gmail(buzon, (i) => { if (i === 3 && falla) { falla = false; throw new Error('sin internet'); } });
  const m = new Motor(datosNuevos(ej.YO), async (d) => { guardado = structuredClone(d); }, g.recoger);
  await m.conectar(FUENTE, '2026-01-01');
  await assert.rejects(m.revisar(), /sin internet/);
  assert.equal(m.yo().gmail.conectado, true, 'la primera página ya quedó guardada');
  await Promise.all([m.revisar(), m.revisar()]);
  assert.deepEqual(g.pedidos, [null, '3', '3', '6', '9'], 'sigue donde quedó y no revisa dos veces a la vez');
  assert.equal(g.desdes[0], '2026-01-01');

  const r = m.reporte('trimestre', TRIMESTRE, HOY);
  // JEP 12,34 y Diners 1234,50. La anulada, la transferencia propia y el pago de tarjeta no suman.
  assert.equal(r.gasto, 124684);
  assert.equal(r.tarjetas, 124684);
  assert.equal(r.entreCuentas, 1400, 'dos avisos, una sola transferencia');
  assert.equal(r.pagosTarjeta, 28765, 'aviso del banco y de la tarjeta, un solo pago');
  assert.equal(r.gastoAnterior, null);
  assert.deepEqual(r.barras.map((b) => b.centavos), [0, 0, 124684]);
  assert.deepEqual(m.yo().sinLeer.map((x) => x.asunto), ['Algo nuevo']);
  assert.ok(!JSON.stringify(guardado).includes('123456'), 'un código de seguridad no deja rastro');

  // Volver a conectar lee todo otra vez sin duplicar ni perder correcciones.
  const id = m.movimientos(TRIMESTRE).find((x) => x.entidad === 'diners')!.id;
  await m.corregir(id, 'interno');
  await m.conectar(FUENTE);
  await m.revisar();
  assert.equal(m.movimientos(TRIMESTRE).length, 5);
  assert.equal(m.reporte('trimestre', TRIMESTRE, HOY).gasto, 1234);
  await m.corregir(id, null);
  assert.equal(m.reporte('trimestre', TRIMESTRE, HOY).gasto, 124684);
  assert.equal((guardado as Datos | null)?.desde, '2026-01-01', 'recuerda desde cuándo se pidió');
  await m.desconectar();
  assert.equal(m.yo().gmail.conectado, false);
  assert.equal(m.movimientos(TRIMESTRE).length, 5);
});

test('una corrección hecha mientras llegan avisos no se pierde', async () => {
  let m: Motor, corregida: Promise<void> | null = null;
  const g = gmail([compra, ej.dinersCompra, ej.titCompra, ej.jaPagos].map((x) => aviso(x)), (i) => { if (i === 3) corregida = m.corregir(m.movimientos(TRIMESTRE)[0].id, 'interno'); });
  m = new Motor(datosNuevos(ej.YO), () => new Promise((si) => setTimeout(si, 5)), g.recoger);
  await m.conectar(FUENTE);
  await m.revisar();
  await corregida;
  const l = m.movimientos(TRIMESTRE);
  assert.equal(l.filter((x) => x.corregido).length, 1);
  assert.equal(l.length, 4);
});

test('un lector mejorado corrige lo guardado una sola vez y conserva las correcciones', async () => {
  const buzon = [compra, ej.dinersCompra, ej.titCompra, ej.jaPagos].map((x) => aviso(x));
  let guardado = datosNuevos(ej.YO);
  const guardar = async (d: Datos) => { guardado = structuredClone(d); };
  const antes = new Motor(guardado, guardar, gmail(buzon).recoger);
  await antes.conectar(FUENTE);
  await antes.revisar();
  const id = antes.movimientos(TRIMESTRE).find((x) => x.entidad === 'diners')!.id;
  await antes.corregir(id, 'interno');
  // Así quedaron los datos de un lector anterior: sin versión, con un nombre mal leído y un aviso que no supo leer.
  const viejo = structuredClone(guardado), jep = buzon[0].id, sinLeer = buzon[2].id;
  delete viejo.lector;
  viejo.movimientos[jep].comercio = 'NOMBRE Y TODO LO DEMAS DEL CORREO';
  delete viejo.movimientos[sinLeer];
  viejo.sinLeer[sinLeer] = { de: 'x', asunto: 'x', recibido: '2026-12-01' };
  viejo.sinLeer.publicidad = { de: 'x', asunto: 'antes no se sabía que era publicidad', recibido: '2026-12-01' };
  delete viejo.desde;

  let falla = true;
  const g = gmail(buzon, () => { if (falla) { falla = false; throw new Error('sin internet'); } });
  const m = new Motor(viejo, guardar, g.recoger);
  await assert.rejects(m.revisar(), /sin internet/);
  await m.revisar();
  await m.revisar();
  assert.deepEqual(g.pedidos, [null, null, '3', '4'], 'si falla lo repite; si sale bien, no vuelve a empezar');
  assert.equal(g.desdes[1], Object.values(viejo.movimientos).map((x) => x.fecha).sort()[0]);
  const l = m.movimientos(TRIMESTRE);
  assert.equal(l.length, 4);
  assert.equal(guardado.movimientos[jep].comercio, 'TIENDA DE PRUEBA');
  assert.deepEqual(l.filter((x) => x.corregido).map((x) => [x.id, x.flujo]), [[id, 'interno']]);
  assert.deepEqual(m.yo().sinLeer, []);
});

test('lo marcado como gasto que ahora se entiende como interno se pregunta una sola vez', async () => {
  const g = gmail([ej.jaPagos, ej.jepFaster, compra, ej.picTarjeta].map((x) => aviso(x)));
  let d = { ...datosNuevos('Otra Persona') };
  const m = new Motor(d, async (x) => { d = x as typeof d; }, g.recoger);
  await m.conectar(FUENTE);
  await m.revisar();
  // Con el nombre sin reconocer, la persona marcó la transferencia como gasto. Luego la app la reconoce.
  const v = m.movimientos(TRIMESTRE).find((x) => x.tipo === 'transferencia')!;
  assert.equal(v.leido, 'revisar');
  const conMarca = { ...structuredClone(d), nombre: ej.YO, correcciones: { [v.id]: 'salida' as const } };
  const nuevo = () => new Motor(structuredClone(conMarca), async () => {}, nada);

  const a = nuevo(), antes = a.reporte('trimestre', TRIMESTRE, HOY).gasto;
  assert.deepEqual(a.dudosas().map((x) => x.id), [v.id]);
  await a.resolverDudosas([v.id], true);
  assert.equal(a.reporte('trimestre', TRIMESTRE, HOY).gasto, antes - v.centavos);
  assert.equal(a.dudosas().length, 0);

  const b = nuevo();
  await b.resolverDudosas([v.id], false);
  assert.deepEqual([b.dudosas().length, b.reporte('trimestre', TRIMESTRE, HOY).gasto], [0, antes], 'si dice que sí es gasto, se respeta');

  const c = nuevo();
  await c.corregir(v.id, 'salida');
  assert.equal(c.dudosas().length, 0, 'lo que marca ahora ya es una decisión informada');
});

test('un pago a otra persona es gasto aunque su cuenta termine como la mía', async () => {
  const ajeno = { ...ej.jaPagos, texto: ej.jaPagos.texto.replace(`destino:* ${ej.YO}`, 'destino:* RUIZ SOTO LUIS').replace('406000001111', '77XXXXXX03') };
  assert.notEqual(ajeno.texto, ej.jaPagos.texto);
  const g = gmail([ajeno].map((x) => aviso(x)));
  let d = { ...datosNuevos(ej.YO), cuentasPropias: ['3303'] };
  const m = new Motor(d, async (x) => { d = x as typeof d; }, g.recoger);
  await m.conectar(FUENTE);
  await m.revisar();
  // Así queda también lo que el botón "No son gasto" cambió antes por error: sin corrección, manda la regla.
  const v = m.movimientos(TRIMESTRE)[0];
  assert.deepEqual([v.flujo, v.corregido, v.gastoCentavos, v.ruta], ['salida', false, 1400, null]);
  await m.corregir(v.id, 'salida');
  await m.resolverDudosas([], true);
  assert.equal(new Motor({ ...structuredClone(d), confirmadas: [] }, async () => {}, nada).dudosas().length, 0, 'ya no se ofrece cambiarlo');
  await m.corregir(v.id, 'interno');
  assert.equal(m.movimientos(TRIMESTRE)[0].flujo, 'interno', 'lo que la persona decide se respeta');

  await assert.rejects(m.cambiarYo(ej.YO, ['3303', '303']), /al menos 4/);
  const vieja = new Motor({ ...structuredClone(d), cuentasPropias: ['303'] }, async () => {}, nada);
  await vieja.cambiarYo(ej.YO, ['303', '4444']);
});

test('si dos avisos resultan ser el mismo, se conserva el que la persona corrigió', () => {
  const d = datosDeEjemplo(HOY), [id, mov] = Object.entries(d.movimientos).find(([, x]) => x.tipo === 'compra' && x.fecha >= TRIMESTRE.desde)!;
  d.movimientos = { a: { ...mov, referencia: '77' }, [id]: { ...mov, referencia: '77' } };
  d.manuales = {};
  d.correcciones = { [id]: 'interno' };
  assert.deepEqual(new Motor(d, async () => {}, nada).movimientos(TRIMESTRE).map((x) => [x.id, x.corregido]), [[id, true]]);
});

test('si no se puede guardar, no se muestra como hecho', async () => {
  const m = new Motor(datosNuevos('Ana Perez'), async () => { throw new Error('sin espacio'); }, nada);
  await assert.rejects(m.cambiarYo('Otro Nombre', []), /sin espacio/);
  assert.equal(m.yo().nombre, 'Ana Perez');
  await assert.rejects(m.cambiarYo('Ana', ['12']), /al menos 4/);
});

test('datos de ejemplo: cada reporte cuadra con su lista', () => {
  const m = new Motor(datosDeEjemplo(HOY), async () => {}, nada);
  for (const [p, t] of [['dia', tramo('dia', HOY)], ['mes', tramo('mes', HOY)], ['trimestre', TRIMESTRE], ['anio', tramo('anio', HOY)], ['rango', { desde: '2026-11-20', hasta: '2026-12-10' }]] as const) {
    const r = m.reporte(p, t, HOY), total = m.movimientos(t).reduce((s, x) => s + x.gastoCentavos, 0);
    assert.ok(total > 0, p);
    assert.equal(r.gasto, total, p);
    assert.equal(r.porComercio.reduce((s, x) => s + x.centavos, 0), total, p);
    if (p !== 'dia') assert.equal(r.barras.reduce((s, x) => s + x.centavos, 0), total, p);
    assert.equal(r.porTarjeta.reduce((s, x) => s + x.centavos, 0), r.tarjetas, p);
  }
  const mes = m.reporte('mes', tramo('mes', HOY), HOY);
  assert.deepEqual([mes.porRevisar, mes.entradas], [1, 145000]);
  assert.ok(mes.gastoAnterior! > 0);
  assert.equal(m.reporte('anio', tramo('anio', HOY), HOY).gastoAnterior, null, 'los datos empiezan en octubre de 2025');
});

test('lo guardado va cifrado y solo abre con la contraseña', async () => {
  const llave = await crearLlave('contrasena-larga'), d = { ...datosDeEjemplo(HOY), fuente: FUENTE };
  const s = await sellar(d, llave), copia = JSON.stringify(s);
  for (const x of ['PEREZ', 'SUPERMERCADO', 'script.google']) assert.ok(!copia.includes(x) && !atob(s.datos).includes(x));
  assert.deepEqual((await abrir(leerCopia(copia), 'contrasena-larga')).datos, d);
  await assert.rejects(abrir(s, 'contrasena-largA'), ClaveIncorrecta);
  assert.notEqual((await sellar(d, llave)).iv, s.iv);
  for (const x of ['', '{}', '[]', 'null', JSON.stringify({ ...s, vueltas: 1 })]) assert.throws(() => leerCopia(x), /no es una copia/);
});

test('el cajón guarda, borra y no deja que dos ventanas se pisen', async () => {
  const llave = await crearLlave('contrasena-larga', undefined, 1000), s = await sellar(datosNuevos('Ana'), llave);
  const a = new Cajon(), b = new Cajon();
  assert.equal(await a.leer(), null);
  await a.guardar(s);
  assert.deepEqual(await b.leer(), s);
  await b.guardar(s);
  await assert.rejects(a.guardar(s), /otra ventana/);
  await a.leer();
  await a.guardar(s);
  await a.borrar();
  assert.equal(await new Cajon().leer(), null);
});

test('el secreto del teléfono abre los datos y se borra con ellos', async () => {
  const llave = await crearLlave('contrasena-larga', undefined, 1000), s = await sellar(datosNuevos('Ana'), llave);
  const secreto = crypto.getRandomValues(new Uint8Array(32)), a = await envolver(llave, secreto, 'id', 'sal');
  const otra = await desenvolver(a, secreto);
  assert.equal((await abrirCon(s, otra)).nombre, 'Ana');
  assert.equal((await abrir(await sellar(datosNuevos('Eva'), otra), 'contrasena-larga')).datos.nombre, 'Eva', 'lo guardado así también abre con la contraseña');
  await assert.rejects(desenvolver(a, crypto.getRandomValues(new Uint8Array(32))));
  const c = new Cajon();
  await c.leer();
  await c.guardar(s);
  await c.guardarAtajo(a);
  assert.deepEqual(await c.leerAtajo(), a);
  await c.borrar();
  assert.equal(await c.leerAtajo(), null);
});

test('al salir a mitad de una lectura no se escribe nada más', async () => {
  let m: Motor, guardados = 0, cierre: Promise<void> | null = null;
  const g = gmail([compra, ej.dinersCompra, ej.titCompra, ej.jaPagos].map((x) => aviso(x)), (i) => { if (i === 3) { assert.equal(m.yo().gmail.leidos, null); cierre = m.cerrar(); } });
  m = new Motor(datosNuevos(ej.YO), async () => { guardados++; }, g.recoger);
  await m.conectar(FUENTE);
  await assert.rejects(m.revisar(), /Vuelve a entrar/);
  await cierre;
  assert.equal(guardados, 1);
});

test('conectar otra vez detiene la lectura anterior', async () => {
  let m: Motor, nueva: Promise<void> | null = null;
  const g = gmail(Array.from({ length: 9 }, () => aviso(compra)), (i) => { if (i === 3 && !nueva) nueva = m.conectar({ ...FUENTE, clave: 'otra' }); });
  m = new Motor(datosNuevos(ej.YO), async () => {}, g.recoger);
  await m.conectar(FUENTE);
  await m.revisar();
  await nueva;
  assert.deepEqual(g.pedidos, [null, '3', null]);
});

test('un corte con Google a media carga se reintenta, y si sigue, continúa donde quedó', async () => {
  const buzon = [aviso(compra), aviso(ej.dinersCompra), aviso(ej.jaPagos), aviso(ej.picTarjeta), aviso(ej.titCompra), aviso(ej.jepRetiro), aviso(ej.picDebito)];
  const corte = () => Object.assign(new Error('No se pudo hablar con Google.'), { codigo: 'google' });
  let cortes = 0, d: Datos = datosNuevos(ej.YO);
  const pausas: number[] = [];
  const g = gmail(buzon, (i) => { if (i === 3 && cortes > 0) { cortes--; throw corte(); } });
  const nuevo = () => new Motor(d, async (x) => { d = structuredClone(x); }, g.recoger, undefined, async (s) => { pausas.push(s); });
  let m = nuevo();
  await m.conectar(FUENTE);
  d = { ...d, cursor: '0' }; m = nuevo();
  cortes = 3;
  await m.revisar();
  assert.deepEqual([pausas, d.cursor, Object.keys(d.movimientos).length], [[2, 5, 15], '7', 7]);
  // Si no vuelve, se rinde, pero lo traído queda y la próxima vez sigue desde ahí.
  d = { ...d, cursor: '0', movimientos: {} }; m = nuevo();
  cortes = 5;
  await assert.rejects(m.revisar(), /sigue donde quedó/);
  assert.deepEqual([d.cursor, Object.keys(d.movimientos).length, m.yo().gmail.leidos], ['3', 3, null]);
  await m.revisar();
  assert.deepEqual([d.cursor, Object.keys(d.movimientos).length], ['7', 7]);
  // Una clave equivocada no se reintenta.
  pausas.length = 0;
  const malo = new Motor(d, async () => {}, async () => { throw Object.assign(new Error('La clave no es correcta.'), { codigo: 'clave' }); }, undefined, async (s) => { pausas.push(s); });
  await assert.rejects(malo.revisar(), /clave/);
  assert.deepEqual(pausas, []);
});

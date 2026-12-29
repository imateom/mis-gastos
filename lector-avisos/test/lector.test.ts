import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as x from './ejemplos.ts';
import { leer, type Movimiento } from '../src/lector.ts';
import { centavos, fechaHora, htmlATexto } from '../src/texto.ts';
import { conciliar, mismaCuenta } from '../src/conciliar.ts';

const mov = (a: { de: string; asunto: string; texto: string }): Movimiento => {
  const r = leer(a);
  assert.equal(r.clase, 'movimiento', `${a.asunto}: ${r.clase}`);
  return (r as { movimiento: Movimiento }).movimiento;
};
const ana = { nombres: ['Ana María Pérez López'] };
const igual = (m: Movimiento, e: Partial<Movimiento>) => assert.partialDeepStrictEqual(m, e);

test('montos y fechas', () => {
  for (const [s, v] of [['34,50', 3450], ['1.234,56', 123456], ['1,234.56', 123456], ['$10', 1000], ['2.5', 250], ['1,234', 123400], ['0.01', 1], ['12.34,', 1234]] as const)
    assert.equal(centavos(s), v, s);
  assert.equal(centavos('abc'), null);
  assert.equal(fechaHora('31/02/2026'), null);
  assert.deepEqual(fechaHora('01/12/2026 17:35'), { fecha: '2026-12-01', hora: '17:35:00' });
});

test('JEP', () => {
  igual(mov({ de: 'TarjetasJEP <tarjetasjep@coopjep.fin.ec>', asunto: 'LA COOPERATIVA JEP LE INFORMA', texto: htmlATexto(x.jepCompraHtml) }),
    { tipo: 'compra', centavos: 1234, fecha: '2026-12-11', hora: '15:48:00', comercio: 'TIENDA DE PRUEBA' });
  igual(mov(x.jepRetiro), { tipo: 'retiro', centavos: 2000 });
  igual(mov(x.jepExterior), { tipo: 'cargo', centavos: 217, cuenta: '406XXXXXX111' });
  igual(mov(x.jepTransferencia(x.YO, 'RUIZ SOTO LUIS')), {
    centavos: 4500, referencia: 'JM2026DIC00000000001', concepto: 'PAGO TALLER', hora: '17:52:25',
    origen: { nombre: x.YO, cuenta: '4060XXXX1111', entidad: null },
    destino: { nombre: 'RUIZ SOTO LUIS', cuenta: '4061XXXX2222', entidad: 'CAC JEP LTDA' } });
  igual(mov(x.jepFaster), { plantilla: 'jep-faster', centavos: 1400, referencia: 'CH2026DIC00000000002' });
  const f = mov(x.jepFast);
  igual(f, { centavos: 625, fecha: '2026-06-09', concepto: 'Almuerzo' });
  assert.equal(f.origen?.nombre, x.YO);
  assert.equal(f.destino?.nombre, 'RUIZ SOTO LUIS');
  igual(mov(x.jepServicio), { tipo: 'pago_servicio', centavos: 45, comercio: 'TRANSPORTE-PRUEBA', cuenta: '4060XXXX1111' });
  igual(mov(x.jepCobro), { tipo: 'cobro', centavos: 4000, costoCentavos: 25, comercio: 'EMPRESA UNO', referencia: '2000001' });
});

test('Pichincha', () => {
  const t3 = mov(x.picT3);
  igual(t3, { centavos: 2200, fecha: '2026-12-10', hora: null, referencia: '60000001', concepto: null });
  assert.ok(t3.origen?.cuenta?.endsWith('4444') && t3.destino?.cuenta?.endsWith('5555'));
  const t2 = mov(x.picT2);
  igual(t2, { centavos: 16000, fecha: '2026-12-03', referencia: '180000001' });
  assert.equal(t2.destino?.nombre, 'RUIZ SOTO LUIS');
  igual(mov(x.picT1), { centavos: 350, referencia: '900000001', concepto: 'Ahorro' });
  assert.equal(mov(x.picT1).destino?.entidad, 'COOP. JARDIN AZUAYO');
  igual(mov(x.picTarjeta), { tipo: 'pago_tarjeta', centavos: 28765, fecha: '2026-10-29' });
  igual(mov(x.picDebito), { tipo: 'compra', centavos: 100, hora: '20:36:00', comercio: 'TIENDA WEB' });
});

test('Diners y Titanium', () => {
  igual(mov(x.dinersCompra), { entidad: 'diners', centavos: 123450, comercio: 'CENTRO COMERCIAL', cuenta: '777' });
  igual(mov(x.titAnula), { tipo: 'compra_anulada', centavos: 100, comercio: 'TELEFONIA UNO', cuenta: '888' });
  igual(mov(x.titPago), { tipo: 'pago_tarjeta_recibido', centavos: 28765, fecha: '2026-11-01' });
});

test('Jardín Azuayo', () => {
  igual(mov(x.jaMovil), { centavos: 2200, costoCentavos: 36, referencia: '510000001', concepto: 'Ahorro',
    origen: { nombre: 'ANA MARIA PEREZ LOPEZ', cuenta: '33XXX03', entidad: null } });
  igual(mov(x.jaRecibida), { plantilla: 'ja-transferencia-recibida', centavos: 2200,
    destino: { nombre: 'ANA MARIA PEREZ LOPEZ', cuenta: '55XXXXXX55', entidad: null } });
  igual(mov(x.jaPagos), { plantilla: 'ja-pagos', centavos: 1400, hora: '15:47:41', concepto: 'Transferencia RED CHAS' });
  igual(mov(x.jaRetiro), { tipo: 'retiro', centavos: 2055, comercio: 'AGENCIA UNO EC' });
  igual(mov(x.jaFallido), { tipo: 'retiro_fallido', centavos: 2055 });
  igual(mov(x.jaCorresponsal('recibió')), { tipo: 'corresponsal_recibido', centavos: 10, referencia: '490000001' });
});

test('códigos, avisos sin movimiento y remitentes ajenos', () => {
  assert.deepEqual(leer(x.picCodigo), { clase: 'secreto' });
  assert.deepEqual(leer(x.jaCodigo), { clase: 'secreto' });
  assert.equal(leer({ ...x.picCodigo, asunto: 'NOTIFICACION BANCO PICHINCHA' }).clase, 'secreto');
  assert.equal(leer(x.picContacto).clase, 'ignorado');
  assert.equal(leer({ ...x.picT3, texto: 'Una plantilla nueva' }).clase, 'desconocido');
  assert.equal(leer({ ...x.picT3, de: 'banco@pichincha.com.falso.ec' }).clase, 'ajeno');
  assert.equal(leer({ ...x.picT3, de: '"banco@pichincha.com" <otro@falso.ec>' }).clase, 'ajeno');
});

test('dos avisos de la misma transferencia propia cuentan una vez y no son gasto', () => {
  const r = conciliar([mov(x.jepFaster), mov(x.jaPagos)], ana);
  assert.equal(r.length, 1);
  assert.equal(r[0].flujo, 'interno');
  assert.equal(r[0].gastoCentavos, 0);
  const s = conciliar([mov(x.jaMovil), mov(x.jaRecibida)], ana);
  assert.equal(s.length, 1);
  assert.equal(s[0].gastoCentavos, 36, 'el costo sí es gasto');
});

test('dos transferencias iguales con distinto comprobante no se juntan', () => {
  const a = mov(x.jaPagos);
  assert.equal(conciliar([a, { ...a, referencia: '510000009' }], ana).length, 2);
  assert.equal(conciliar([a, { ...a }], ana).length, 1, 'mismo comprobante');
  // Un solo aviso de JEP no puede absorber dos transferencias de Jardín Azuayo.
  assert.equal(conciliar([mov(x.jepFaster), a, { ...a, referencia: '510000009', hora: '15:48:20' }], ana).length, 2);
});

test('salida, entrada y transferencia ajena', () => {
  const flujo = (o: string, d: string) => conciliar([mov(x.jepTransferencia(o, d))], ana)[0].flujo;
  assert.equal(flujo(x.YO, 'RUIZ SOTO LUIS'), 'salida');
  assert.equal(flujo('RUIZ SOTO LUIS', x.YO), 'entrada');
  assert.equal(flujo('RUIZ SOTO LUIS', 'VERA PAZ INES'), 'revisar');
  assert.equal(conciliar([mov(x.picT2)], ana)[0].flujo, 'salida');
  assert.equal(conciliar([mov(x.picT3)], ana)[0].flujo, 'interno');
});

test('pagar la tarjeta no es un gasto nuevo', () => {
  const r = conciliar([mov(x.picTarjeta), mov(x.titPago)], ana);
  assert.equal(r.length, 1);
  assert.equal(r[0].gastoCentavos, 0);
  assert.equal(conciliar([mov(x.picTarjeta)], ana)[0].flujo, 'interno');
  assert.equal(conciliar([mov(x.picTarjeta)], { nombres: ['LUIS RUIZ SOTO'] })[0].flujo, 'salida');
});

test('anulaciones y retiros fallidos, lleguen en el orden que lleguen', () => {
  for (const par of [[x.titCompra, x.titAnula], [x.titAnula, x.titCompra], [x.jaRetiro, x.jaFallido], [x.jaFallido, x.jaRetiro]]) {
    const r = conciliar(par.map(mov), ana);
    assert.equal(r.length, 1);
    assert.equal(r[0].flujo, 'anulado');
    assert.equal(r[0].gastoCentavos, 0);
  }
  // Una anulación solo cancela una compra.
  assert.deepEqual(conciliar([mov(x.titCompra), mov(x.titCompra), mov(x.titAnula)], ana).map((g) => g.flujo).sort(), ['anulado', 'salida']);
});

test('cuentas tapadas', () => {
  assert.ok(mismaCuenta('33XXX03', 'XXX3303'));
  assert.ok(!mismaCuenta('4060XXXX1111', '4060XXXX2222'));
  assert.ok(!mismaCuenta(null, null));
});

test('reverso de JEP: anula la compra anterior más cercana con el mismo monto', () => {
  igual(mov(x.jepReverso), { tipo: 'compra_anulada', centavos: 428, hora: '19:27:00', comercio: 'DLC VIAJES' });
  const r = conciliar([x.jepReverso, ...x.jepViajes].map(mov), ana);
  assert.deepEqual(r.map((g) => [g.principal.hora, g.flujo, g.gastoCentavos]),
    [['17:17:00', 'salida', 428], ['18:51:00', 'anulado', 0], ['19:26:00', 'salida', 461]]);
});

test('renovación de tarjeta JEP y transferencia recibida sin "Fecha y hora"', () => {
  igual(mov(x.jepRenovacion), { tipo: 'cargo', centavos: 209, fecha: '2026-11-25', cuenta: '406XXXXXX111' });
  const m = mov(x.jaPagosRecibida);
  igual(m, { tipo: 'transferencia', centavos: 100, fecha: '2026-12-05', hora: '09:53:17', destino: { nombre: 'ANA MARIA PEREZ LOPEZ', cuenta: '33XXX03', entidad: null } });
  assert.equal(conciliar([m], ana)[0].flujo, 'entrada');
});

test('Jardín Azuayo en HTML: el nombre del beneficiario termina donde empieza la sección siguiente', () => {
  const lee = (destino: string) => mov({ ...x.jaMovil, texto: htmlATexto(x.jaMovilHtml(destino)) });
  const m = lee('RUIZ SOTO LUIS');
  igual(m, { centavos: 740, costoCentavos: 36, referencia: '510000003', concepto: 'Pago de prueba', origen: { nombre: 'ANA MARIA PEREZ LOPEZ', cuenta: '33XXX03', entidad: null },
    destino: { nombre: 'RUIZ SOTO LUIS', cuenta: '55XXXXXX66', entidad: null } });
  assert.equal(conciliar([m], ana)[0].flujo, 'salida');
  assert.equal(conciliar([lee('ANA MARIA PEREZ LOPEZ')], ana)[0].flujo, 'interno', 'a una cuenta propia');
});

test('un nombre o concepto demasiado largo se deja vacío', () => {
  const m = mov({ ...x.jaMovil, texto: x.jaMovil.texto.replace('Ahorro |', `${'palabra '.repeat(30)}|`) });
  igual(m, { centavos: 2200, concepto: null });
});

test('quien escribe en la app solo un nombre y un apellido también es reconocido', () => {
  const flujo = (o: string, d: string, nombre: string) => conciliar([mov(x.jepTransferencia(o, d))], { nombres: [nombre] })[0].flujo;
  assert.equal(flujo('PEREZ LOPEZ ANA MARIA', 'RUIZ SOTO LUIS', 'Ana Pérez'), 'salida');
  assert.equal(flujo('RUIZ SOTO LUIS', 'PEREZ LOPEZ ANA MARIA', 'Ana Pérez'), 'entrada');
  assert.equal(flujo('PEREZ LOPEZ ANA MARIA', 'PEREZ LOPEZ JOSE', 'Ana Pérez'), 'salida', 'un familiar con los mismos apellidos es otra persona');
  assert.equal(flujo('PEREZ LOPEZ ANA MARIA', 'RUIZ SOTO LUIS', 'Ana'), 'revisar', 'una sola palabra no alcanza');
});

test('pago de servicios de Jardín Azuayo', () => {
  igual(mov({ de: 'jasac@jardinazuayo.fin.ec', asunto: 'COAC Jardín Azuayo - Móvil: Pago de servicios', texto: htmlATexto(x.jaServicioHtml) }),
    { tipo: 'pago_servicio', centavos: 630, fecha: '2026-08-14', hora: '10:20:22', comercio: 'RECARGAS PRUEBA - PAQUETE', cuenta: '33XXX03', referencia: '510000004' });
});

test('avisos que repiten o anuncian un movimiento, y los informativos, no van a la lista por revisar', () => {
  assert.equal(leer(x.jepProcesada).clase, 'ignorado');
  assert.equal(leer(x.jepAnuncio).clase, 'ignorado');
  assert.equal(leer(x.jepRenovacion).clase, 'movimiento', 'el cobro real de la renovación sí cuenta');
  assert.equal(leer({ ...x.jepProcesada, texto: 'TRANSFERENCIA ACREDITADA en su cuenta por $7.00' }).clase, 'desconocido', 'otra plantilla se revisa');
  for (const asunto of ['Ya puedes usar Apple Pay', 'Ya puedes usar Apple Pay con tu Tarjeta Jep en miles de comercios', 'VINCULACION JEP FASTER', 'OLVIDO DE USUARIO'])
    assert.equal(leer({ de: x.jepProcesada.de, asunto, texto: 'Estimado(a)' }).clase, 'ignorado', asunto);
  assert.equal(leer({ de: x.jepProcesada.de, asunto: 'OLVIDO DE CONTRASEÑA', texto: 'Estimado(a)' }).clase, 'secreto');
});

test('pagar la propia tarjeta no es gasto aunque en la app el nombre esté corto', () => {
  const m = mov(x.picTarjeta), pago = { ...m, destino: { ...m.destino!, nombre: 'ANA MARIA PEREZ LOPEZ' } };
  assert.equal(conciliar([pago], { nombres: ['Ana Pérez'] })[0].flujo, 'interno');
  assert.equal(conciliar([pago], { nombres: ['Luis Ruiz'] })[0].flujo, 'salida');
});

test('el nombre de otra persona pesa más que los dígitos de la cuenta', () => {
  const base = mov(x.jaMovil);
  const flujo = (nombre: string | null, cuenta: string, propias: string[], nombres = ['Ana Pérez']) =>
    conciliar([{ ...base, destino: { nombre, cuenta, entidad: null } }], { nombres, cuentasPropias: propias })[0].flujo;
  assert.equal(flujo('SOTO VERA LUIS PEDRO', '55XXX11', ['1111']), 'salida', 'coinciden dos dígitos por azar');
  assert.equal(flujo('SOTO VERA LUIS PEDRO', '550001111', ['1111']), 'salida', 'también con cuatro');
  assert.equal(flujo('PEREZ LOPEZ JOSE', '55XXX11', ['1111']), 'salida', 'un familiar');
  assert.equal(flujo('PEREZ ANA', '55XXX11', ['1111'], ['Ana María Pérez López']), 'interno', 'su nombre recortado');
  assert.equal(flujo(null, '55XXX11', ['1111']), 'revisar', 'sin nombre, dos dígitos no bastan');
  assert.equal(flujo(null, '550001111', ['111']), 'revisar', 'ni tres');
  assert.equal(flujo(null, '550001111', ['1111']), 'interno');
  assert.equal(flujo(null, '55XXX22', ['1111']), 'salida');
  assert.equal(flujo('ANA MARIA PEREZ LOPEZ', '55XXX22', []), 'interno');
});

test('no junta transferencias iguales a personas distintas', () => {
  const [a, b] = [mov(x.jepFaster), mov(x.jaPagos)];
  assert.equal(conciliar([a, b], ana).length, 1);
  assert.equal(conciliar([a, { ...b, destino: { ...b.destino!, nombre: 'SOTO VERA LUIS PEDRO' } }], ana).length, 2);
});

test('avisos de meses anteriores', () => {
  igual(mov(x.jepDeposito), { tipo: 'deposito', centavos: 7000, fecha: '2026-02-03', hora: '09:15:00' });
  const vieja = (d: string) => { const a = x.picVieja(d); return mov({ ...a, texto: htmlATexto(a.texto) }); };
  igual(vieja('TIENDA UNO S.A.'), { tipo: 'transferencia', centavos: 1840, fecha: '2026-02-03', referencia: '70000001', concepto: null,
    origen: { nombre: null, cuenta: 'XXXXXX4444', entidad: null }, destino: { nombre: 'TIENDA UNO S.A.', cuenta: 'XXXXXX5555', entidad: null } });
  igual(mov(x.picMayo), { tipo: 'transferencia', centavos: 3300, fecha: '2026-05-04', referencia: '70000002', concepto: null });
  igual(mov(x.picTarjetaVieja), { tipo: 'pago_tarjeta', centavos: 9110, fecha: '2026-02-03', referencia: '70000003' });
  igual(mov(x.picTarjetaVieja).destino as never, { nombre: 'ANA PEREZ L', cuenta: '3600XXXXXX7777', entidad: 'BANCO DINERS CLUB' } as never);
  // La copia de lo que se mandó a sí misma no se cuenta dos veces; lo que manda otro sí es dinero recibido.
  assert.equal(leer(x.picRecibida('Perez Lopez Ana Maria')).clase, 'ignorado');
  const flujo = (m: Movimiento) => conciliar([m], ana)[0].flujo;
  assert.deepEqual([flujo(mov(x.picRecibida('Ruiz Soto Luis'))), flujo(vieja('TIENDA UNO S.A.')), flujo(vieja(x.YO)), flujo(mov(x.picMayo)), flujo(mov(x.picTarjetaVieja)), flujo(mov(x.jepDeposito))],
    ['entrada', 'salida', 'interno', 'interno', 'interno', 'entrada']);
  for (const a of [x.jepClave, x.jaPlazo, x.jaProgramado, x.jaCertificado]) assert.equal(leer(a).clase, 'ignorado', a.asunto);
  assert.equal(leer(x.picActivacion).clase, 'secreto');
});

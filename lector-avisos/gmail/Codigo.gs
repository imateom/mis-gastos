/**
 * Entrega a la app los avisos de los bancos que llegan a este Gmail.
 * Vive en la cuenta de cada persona. Lee correos y puede dejar un reporte en este mismo buzón.
 * No puede enviar correos a nadie, ni cambiar o borrar los que hay.
 * La app del teléfono lo llama con la clave; sin la clave correcta no mira el correo.
 *
 *   preparar()       crea la clave, la muestra y cuenta los avisos de los últimos 30 días.
 *   cambiarClave()   crea otra clave y deja sin efecto la anterior.
 */
var REMITENTES = [
  'tarjetasjep@coopjep.fin.ec',
  'jepvirtual@coopjep.fin.ec',
  'operaciones@coopjep.fin.ec',
  'banco@pichincha.com',
  'documentoselectronicos@pichincha.com',
  'servicios@dinersclub.com.ec',
  'servicios@titanium.com.ec',
  'info@e-facturacioninterdin.com',
  'jasac@jardinazuayo.fin.ec',
];
// Los correos con códigos ni siquiera salen de Gmail. La app los descarta también, por si cambia el asunto.
var SIN_CODIGOS = ['código de seguridad', 'código de confirmación', 'código de verificación', 'clave temporal', 'OTP'];
// Avisos de que alguien entró a la banca: no traen movimientos y son muchos.
var SIN_MOVIMIENTO = ['Ingreso con éxito', 'Inicio Sesión'];

var DIA = 24 * 60 * 60 * 1000;
var MAXIMO_AVISOS = 40;
var MAXIMO_LETRAS = 1500000;

function preparar() {
  // Google deja aceptar solo algunos permisos: si falta uno, lo vuelve a pedir aquí.
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('CLAVE')) props.setProperty('CLAVE', nuevaClave_());
  var cuenta = contar_();
  console.log('Clave para la app: ' + props.getProperty('CLAVE'));
  console.log('Avisos de los últimos 30 días: ' + JSON.stringify(cuenta, null, 2));
  return cuenta;
}

function cambiarClave() {
  var clave = nuevaClave_();
  PropertiesService.getScriptProperties().setProperty('CLAVE', clave);
  console.log('Clave nueva para la app: ' + clave);
}

/** Recibe {clave, cursor, desde} y responde {avisos, cursor, faltan}. La clave va en el cuerpo, nunca en la dirección. */
function doPost(e) {
  // Siempre responde JSON: si el programa se cae, el navegador solo ve un bloqueo y no la causa.
  var pedido;
  try {
    pedido = JSON.parse(e.postData.contents);
    var clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave || !pedido || pedido.clave !== clave) return responder_({ error: 'clave' });
    if (pedido.accion === 'reportes') return responder_(programar_(pedido));
    return responder_(pagina_(pedido.cursor, pedido.desde));
  } catch (error) {
    console.error(error);
    return responder_({ error: pedido && pedido.accion === 'reportes' ? 'reportes' : 'programa' });
  }
}

function pagina_(cursor, inicio) {
  // El cursor lo guarda la app: desde cuándo, hasta dónde llegó y qué correos de los últimos días ya tiene.
  var c = cursor ? JSON.parse(cursor) : { desde: inicio_(inicio), hasta: 0, vistos: {} };
  var desde = Math.max(c.desde, c.hasta - DIA); // mira un día atrás por si un correo apareció tarde
  var ids = buscar_(desde).reverse().filter(function (id) { return !(id in c.vistos); });

  var avisos = [], letras = 0, i = 0;
  for (; i < ids.length && i < MAXIMO_AVISOS && letras < MAXIMO_LETRAS; i++) {
    var m = leer_(ids[i], { format: 'full' });
    var de = cabecera_(m.payload, 'From');
    if (REMITENTES.indexOf(direccion_(de)) >= 0) {
      var a = {
        id: ids[i],
        de: direccion_(de),
        asunto: descifrar_(cabecera_(m.payload, 'Subject')),
        html: cuerpo_(m.payload, 'text/html'),
        texto: '',
        autenticacion: cabecera_(m.payload, 'Authentication-Results'),
      };
      if (!a.html) a.texto = cuerpo_(m.payload, 'text/plain');
      avisos.push(a);
      letras += a.html.length + a.texto.length;
    }
    c.vistos[ids[i]] = Number(m.internalDate);
    c.hasta = Math.max(c.hasta, Number(m.internalDate));
  }
  Object.keys(c.vistos).forEach(function (id) { if (c.vistos[id] < c.hasta - 2 * DIA) delete c.vistos[id]; });
  return { avisos: avisos, cursor: JSON.stringify(c), faltan: i < ids.length };
}

/** La primera con ese nombre: Gmail pone su anotación arriba y las de abajo pudo escribirlas el remitente. */
function cabecera_(parte, nombre) {
  var h = (parte.headers || []).filter(function (x) { return x.name.toLowerCase() === nombre.toLowerCase(); })[0];
  return h ? h.value.replace(/\s+/g, ' ').trim() : '';
}

/** Primer texto del tipo pedido, sin imágenes ni archivos adjuntos. */
function cuerpo_(parte, tipo) {
  if (parte.mimeType === tipo && !parte.filename && parte.body && parte.body.data) {
    var d = parte.body.data;
    var bytes = typeof d === 'string' ? Utilities.base64DecodeWebSafe(d) : d;
    var letras = cabecera_(parte, 'Content-Type').match(/charset="?([\w-]+)/i);
    return Utilities.newBlob(bytes).getDataAsString(letras ? letras[1] : 'UTF-8');
  }
  var partes = parte.parts || [];
  for (var i = 0; i < partes.length; i++) {
    var t = cuerpo_(partes[i], tipo);
    if (t) return t;
  }
  return '';
}

/** Asuntos escritos como =?UTF-8?Q?...?=, por si Gmail los entrega sin abrir. */
function descifrar_(s) {
  return s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([\w-]+)\?([bq])\?([^?]*)\?=/gi, function (_, letras, modo, dato) {
    var bytes = /b/i.test(modo) ? Utilities.base64Decode(dato) : [];
    if (!/b/i.test(modo)) dato.replace(/_/g, ' ').replace(/=([0-9a-f]{2})|([\s\S])/gi, function (_, hex, c) {
      var n = hex ? parseInt(hex, 16) : c.charCodeAt(0);
      bytes.push(n > 127 ? n - 256 : n);
    });
    return Utilities.newBlob(bytes).getDataAsString(letras);
  });
}

function contar_() {
  var cuenta = {};
  buscar_(Date.now() - 30 * DIA).forEach(function (id) {
    var m = leer_(id, { format: 'metadata', metadataHeaders: ['From', 'Authentication-Results'] });
    var de = '', firma = 'sin dato';
    m.payload.headers.forEach(function (h) {
      if (/^from$/i.test(h.name)) de = direccion_(h.value);
      if (/^authentication-results$/i.test(h.name) && firma === 'sin dato') {
        var r = h.value.match(/dmarc=(\w+)/i) || h.value.match(/dkim=(\w+)/i);
        if (r) firma = r[0].toLowerCase();
      }
    });
    if (REMITENTES.indexOf(de) < 0) return;
    var k = de + ' (' + firma + ')';
    cuenta[k] = (cuenta[k] || 0) + 1;
  });
  return cuenta;
}

/** Gmail limita cuántos correos se leen por minuto: si se queja, espera y vuelve a intentar. */
function leer_(id, opciones) {
  for (var espera = 2000; ; espera *= 2) {
    try {
      return Gmail.Users.Messages.get('me', id, opciones);
    } catch (error) {
      if (espera > 32000 || !/rate|quota|limit|429/i.test(String(error))) throw error;
      Utilities.sleep(espera);
    }
  }
}

function buscar_(desde) {
  var q = 'from:(' + REMITENTES.join(' OR ') + ') after:' + Math.floor(desde / 1000) +
    SIN_CODIGOS.concat(SIN_MOVIMIENTO).map(function (s) { return ' -subject:"' + s + '"'; }).join('');
  var ids = [], pagina;
  do {
    var r = Gmail.Users.Messages.list('me', { q: q, maxResults: 500, pageToken: pagina });
    (r.messages || []).forEach(function (m) { ids.push(m.id); });
    pagina = r.nextPageToken;
  } while (pagina);
  return ids;
}

function inicio_(desde) {
  if (!desde) return Date.now() - 30 * DIA;
  var t = Date.parse(desde + 'T00:00:00-05:00');
  if (isNaN(t)) throw new Error('El inicio debe tener la forma AAAA-MM-DD.');
  return t;
}

function direccion_(valor) {
  var m = valor.match(/<([^<>]+)>\s*$/);
  return (m ? m[1] : valor).trim().toLowerCase();
}

function nuevaClave_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function responder_(datos) {
  return ContentService.createTextOutput(JSON.stringify(datos)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Reportes por correo ----------
// La app manda los totales y la lista de gastos. Aquí se guarda lo último de cada período y, cuando cierra, se deja en este buzón.

var FRECUENCIAS = { semanal: 'semana', mensual: 'mes', trimestral: 'trimestre', anual: 'año' };
var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var MAXIMO_GASTOS = 200;
var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Recibe {frecuencias, reportes, probar}. Sin frecuencias, apaga los reportes y borra lo guardado. */
function programar_(pedido) {
  var props = PropertiesService.getScriptProperties();
  var elegidas = Object.keys(FRECUENCIAS).filter(function (f) { return (pedido.frecuencias || []).indexOf(f) >= 0; });
  var reportes = (pedido.reportes || []).slice(0, 8).map(limpiar_);

  Object.keys(FRECUENCIAS).forEach(function (f) {
    if (elegidas.indexOf(f) < 0) olvidar_(props, f, null);
    // Al encenderlo, el primero llega cuando cierre el período en curso.
    else if (!props.getProperty('ENVIADO_' + f)) props.setProperty('ENVIADO_' + f, cerrado_(f, hoy_()).desde);
  });
  reportes.forEach(function (r) {
    if (elegidas.indexOf(r.frecuencia) >= 0) guardar_(props, r);
  });

  var relojes = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'dejarReportes'; });
  if (elegidas.length && !relojes.length) ScriptApp.newTrigger('dejarReportes').timeBased().everyDays(1).atHour(7).create();
  if (!elegidas.length) relojes.forEach(function (t) { ScriptApp.deleteTrigger(t); });

  if (pedido.probar && reportes.length) dejar_(reportes[0], true);
  return { reportes: elegidas };
}

/** Corre sola cada mañana. Si un día falla, al siguiente deja lo que faltó. */
function dejarReportes() {
  var props = PropertiesService.getScriptProperties();
  Object.keys(FRECUENCIAS).forEach(function (f) {
    var enviado = props.getProperty('ENVIADO_' + f), t = cerrado_(f, hoy_());
    if (!enviado || enviado >= t.desde) return;
    dejar_(guardado_(props, f, t.desde) || { frecuencia: f, desde: t.desde, hasta: t.hasta, vacio: true }, false);
    props.setProperty('ENVIADO_' + f, t.desde);
    olvidar_(props, f, t.desde);
  });
}

/** Google admite 9 KB por dato, así que un reporte largo se guarda en partes. */
function guardar_(props, r) {
  var clave = 'REPORTE_' + r.frecuencia + '_' + r.desde, partes = JSON.stringify(r).match(/[\s\S]{1,4000}/g);
  props.getKeys().forEach(function (k) { if (k.indexOf(clave) === 0) props.deleteProperty(k); });
  partes.forEach(function (p, i) { props.setProperty(clave + '_' + i, p); });
}

function guardado_(props, f, desde) {
  var clave = 'REPORTE_' + f + '_' + desde;
  var texto = props.getProperty(clave) || ''; // así lo guardaba la versión anterior
  for (var i = 0, p; (p = props.getProperty(clave + '_' + i)); i++) texto += p;
  return texto ? JSON.parse(texto) : null;
}

/** Borra lo guardado hasta esa fecha; con null, todo lo de esa frecuencia. */
function olvidar_(props, f, hasta) {
  var inicio = 'REPORTE_' + f + '_';
  props.getKeys().forEach(function (k) {
    if (k.indexOf(inicio) === 0 && (!hasta || k.slice(inicio.length, inicio.length + 10) <= hasta)) props.deleteProperty(k);
  });
  if (!hasta) props.deleteProperty('ENVIADO_' + f);
}

/** Acepta solo números, fechas y nombres cortos: quien tenga la clave no puede dejar aquí un mensaje cualquiera. */
function limpiar_(r) {
  var fecha = function (s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('Fecha no válida.'); return s; };
  var monto = function (n) { if (typeof n !== 'number' || !isFinite(n)) throw new Error('Monto no válido.'); return Math.round(n); };
  var nombre = function (s) { return String(s).replace(/https?:|www\.|[\/<>]/gi, ' ').slice(0, 40); };
  if (!FRECUENCIAS.hasOwnProperty(r.frecuencia)) throw new Error('Frecuencia no válida.');
  var limpio = { frecuencia: r.frecuencia, desde: fecha(r.desde), hasta: fecha(r.hasta), guardado: hoy_() };
  ['gasto', 'tarjetas', 'efectivo', 'entreCuentas', 'pagosTarjeta', 'entradas', 'porRevisar'].forEach(function (k) { limpio[k] = monto(r[k]); });
  limpio.gastoAnterior = r.gastoAnterior === null || r.gastoAnterior === undefined ? null : monto(r.gastoAnterior);
  limpio.comercios = (r.comercios || []).slice(0, 5).map(function (c) {
    return { nombre: nombre(c.nombre), centavos: monto(c.centavos) };
  });
  limpio.meses = (r.meses || []).slice(0, 12).map(function (m) { return { desde: fecha(m.desde), centavos: monto(m.centavos) }; });
  limpio.gastos = (r.gastos || []).slice(0, MAXIMO_GASTOS).map(function (g) { return { fecha: fecha(g.fecha), nombre: nombre(g.nombre), centavos: monto(g.centavos) }; });
  limpio.otrosGastos = monto(r.otrosGastos || 0) + Math.max(0, (r.gastos || []).length - MAXIMO_GASTOS);
  return limpio;
}

function hoy_() {
  return Utilities.formatDate(new Date(), 'America/Guayaquil', 'yyyy-MM-dd');
}

/** El último período ya terminado. La semana va de lunes a domingo. */
function cerrado_(f, hoy) {
  var p = hoy.split('-').map(Number), anio = p[0], mes = p[1] - 1;
  var texto = function (n) { return new Date(n).toISOString().slice(0, 10); };
  if (f === 'semanal') {
    var lunes = Date.UTC(anio, mes, p[2]);
    lunes -= ((new Date(lunes).getUTCDay() + 6) % 7) * DIA;
    return { desde: texto(lunes - 7 * DIA), hasta: texto(lunes - DIA) };
  }
  var largo = f === 'mensual' ? 1 : f === 'trimestral' ? 3 : 12;
  var inicio = Math.floor(mes / largo) * largo;
  return { desde: texto(Date.UTC(anio, inicio - largo, 1)), hasta: texto(Date.UTC(anio, inicio, 0)) };
}

/** Agrega el reporte a este buzón. No es un envío: el permiso no alcanza para escribirle a nadie más. */
function dejar_(r, prueba) {
  var yo = Gmail.Users.getProfile('me').emailAddress;
  var asunto = (prueba ? 'Prueba: ' : '') + 'Mis gastos, ' + nombre_(r);
  var crudo = [
    'From: Mis gastos <' + yo + '>', 'To: ' + yo,
    'Subject: =?UTF-8?B?' + Utilities.base64Encode(asunto, Utilities.Charset.UTF_8) + '?=',
    'MIME-Version: 1.0', 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
    Utilities.base64Encode(html_(r), Utilities.Charset.UTF_8),
  ].join('\r\n');
  Gmail.Users.Messages.insert({ labelIds: ['INBOX', 'UNREAD'], raw: Utilities.base64EncodeWebSafe(crudo, Utilities.Charset.UTF_8) }, 'me');
}

function nombre_(r) {
  var d = r.desde.split('-').map(Number);
  if (r.frecuencia === 'mensual') return MESES[d[1] - 1] + ' de ' + d[0];
  if (r.frecuencia === 'trimestral') return MESES[d[1] - 1] + ' a ' + MESES[d[1] + 1] + ' de ' + d[0];
  if (r.frecuencia === 'anual') return 'año ' + d[0];
  return 'semana del ' + dia_(r.desde) + ' al ' + dia_(r.hasta);
}

function dia_(f) {
  var d = f.split('-').map(Number);
  return d[2] + ' de ' + MESES[d[1] - 1];
}

function diaSemana_(f) {
  return DIAS[new Date(f + 'T00:00:00Z').getUTCDay()] + ' ' + dia_(f);
}

/** Semana y mes: todos los gastos, día por día. Trimestre y año: total de cada mes y los gastos más grandes. */
function gastos_(r, tabla, titulo) {
  if (!r.gastos || !r.gastos.length) return ''; // la app instalada todavía no los manda
  var porDia = r.frecuencia === 'semanal' || r.frecuencia === 'mensual', cuerpo = '';
  if (!porDia && r.meses.length) cuerpo += titulo('Mes por mes') + tabla(r.meses.map(function (m) { return [MESES[Number(m.desde.slice(5, 7)) - 1], m.centavos]; }));
  if (porDia) {
    var dias = {};
    r.gastos.forEach(function (g) { (dias[g.fecha] = dias[g.fecha] || []).push(g); });
    cuerpo += titulo('Tus gastos, día por día');
    Object.keys(dias).sort().forEach(function (f) {
      cuerpo += '<p style="font-weight:bold;margin:0">' + diaSemana_(f) + '</p>' + tabla(dias[f].map(function (g) { return [g.nombre, g.centavos]; }));
    });
  } else {
    cuerpo += titulo('Tus gastos más grandes') + tabla(r.gastos.slice().sort(function (a, b) { return b.centavos - a.centavos; }).map(function (g) { return [dia_(g.fecha) + ': ' + g.nombre, g.centavos]; }));
  }
  if (r.otrosGastos > 0) cuerpo += '<p style="margin:0 0 16px">' + (r.otrosGastos === 1 ? 'Hay 1 gasto más' : 'Hay ' + r.otrosGastos + ' gastos más') + ' en la app.</p>';
  return cuerpo;
}

function dinero_(c) {
  var n = Math.abs(c), entero = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  return (c < 0 ? '-' : '') + '$' + entero + ',' + ('0' + (n % 100)).slice(-2);
}

function html_(r) {
  var seguro = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var parrafo = function (s) { return '<p style="margin:0 0 16px">' + s + '</p>'; };
  var tabla = function (filas) {
    return '<table style="width:100%;border-collapse:collapse;margin:0 0 24px">' + filas.map(function (f) {
      return '<tr><td style="padding:8px 0;border-bottom:1px solid #ddd">' + seguro(f[0]) + '</td><td style="padding:8px 0;border-bottom:1px solid #ddd;text-align:right">' + dinero_(f[1]) + '</td></tr>';
    }).join('') + '</table>';
  };
  var titulo = function (s) { return '<h2 style="font-size:16px;margin:0 0 8px">' + s + '</h2>'; };
  var cuerpo = '<h1 style="font-size:20px;margin:0 0 16px">' + seguro('Tu ' + (r.frecuencia === 'anual' ? nombre_(r) : r.frecuencia === 'semanal' ? nombre_(r) : FRECUENCIAS[r.frecuencia] + ': ' + nombre_(r))) + '</h1>';
  if (r.vacio) {
    cuerpo += parrafo('No abriste la app en ese período, así que no hay totales que mostrar. Ábrela para ponerla al día.');
  } else {
    cuerpo += '<p style="font-size:32px;font-weight:bold;margin:0">' + dinero_(r.gasto) + '</p>' + parrafo('Total gastado');
    if (r.guardado <= r.hasta) cuerpo += parrafo('Incluye datos hasta el ' + dia_(r.guardado) + ', la última vez que se actualizó la app.');
    if (r.gastoAnterior !== null) {
      var d = r.gasto - r.gastoAnterior;
      cuerpo += parrafo(d === 0 ? 'Lo mismo que en el período anterior.' : dinero_(Math.abs(d)) + (d > 0 ? ' más' : ' menos') + ' que en el período anterior.');
    }
    cuerpo += tabla([['Con tarjeta', r.tarjetas], ['En efectivo', r.efectivo], ['Dinero que recibiste', r.entradas], ['Entre tus cuentas (no es gasto)', r.entreCuentas], ['Pagos de tarjetas (no es gasto)', r.pagosTarjeta]]);
    if (r.comercios.length) cuerpo += titulo('Donde más gastaste') + tabla(r.comercios.map(function (c) { return [c.nombre, c.centavos]; }));
    cuerpo += gastos_(r, tabla, titulo);
    if (r.porRevisar > 0) cuerpo += parrafo(r.porRevisar === 1 ? 'Hay 1 movimiento por revisar en la app.' : 'Hay ' + r.porRevisar + ' movimientos por revisar en la app.');
  }
  return '<div style="font-family:sans-serif;font-size:15px;color:#222;max-width:480px;margin:0 auto;padding:16px">' + cuerpo + '</div>';
}

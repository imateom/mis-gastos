/**
 * Entrega a la app los avisos de los bancos que llegan a este Gmail.
 * Vive en la cuenta de cada persona. Solo puede leer: no envía, cambia ni borra correos.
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
  try {
    var pedido = JSON.parse(e.postData.contents);
    var clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave || !pedido || pedido.clave !== clave) return responder_({ error: 'clave' });
    return responder_(pagina_(pedido.cursor, pedido.desde));
  } catch (error) {
    console.error(error);
    return responder_({ error: 'programa' });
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

import { centavos, fechaHora, normalizar } from './texto.ts';

/** Súbela cuando un cambio altere lo que se saca de un aviso: la app vuelve a leer los que ya guardó. */
export const VERSION_LECTOR = 4;

export type Entidad = 'jep' | 'pichincha' | 'diners' | 'titanium' | 'jardin_azuayo';
export type Tipo =
  | 'compra' | 'retiro' | 'transferencia' | 'pago_servicio' | 'cargo' | 'cobro'
  | 'pago_tarjeta' | 'pago_tarjeta_recibido' | 'corresponsal' | 'corresponsal_recibido'
  | 'deposito' | 'compra_anulada' | 'retiro_fallido';

export interface Parte { nombre: string | null; cuenta: string | null; entidad: string | null }

export interface Movimiento {
  entidad: Entidad;
  plantilla: string;
  tipo: Tipo;
  centavos: number;
  costoCentavos: number;
  /** Hora local de Ecuador, tal como la escribe la entidad. */
  fecha: string;
  hora: string | null;
  comercio: string | null;
  cuenta: string | null;
  origen: Parte | null;
  destino: Parte | null;
  referencia: string | null;
  concepto: string | null;
}

export type Lectura =
  | { clase: 'movimiento'; movimiento: Movimiento }
  | { clase: 'estado_cuenta'; entidad: Entidad }
  /** Trae un código o una clave: no se guarda nada de su contenido. */
  | { clase: 'secreto' }
  | { clase: 'ignorado'; entidad: Entidad }
  /** Es de una entidad conocida, pero no se reconoce la plantilla: hay que revisarlo. */
  | { clase: 'desconocido'; entidad: Entidad }
  | { clase: 'ajeno' };

export interface Aviso { de: string; asunto: string; texto: string }

export const REMITENTES: Record<string, Entidad> = {
  'tarjetasjep@coopjep.fin.ec': 'jep',
  'jepvirtual@coopjep.fin.ec': 'jep',
  'operaciones@coopjep.fin.ec': 'jep',
  'banco@pichincha.com': 'pichincha',
  'documentoselectronicos@pichincha.com': 'pichincha',
  'servicios@dinersclub.com.ec': 'diners',
  'servicios@titanium.com.ec': 'titanium',
  'info@e-facturacioninterdin.com': 'diners',
  'jasac@jardinazuayo.fin.ec': 'jardin_azuayo',
};

const NUM = String.raw`(?:USD\s*)?\$?\s*(\d[\d.,]*)`;
const FH = String.raw`(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})((?:\s+\d{2}:\d{2}(?::\d{2})?)?)`;

const SECRETO_ASUNTO = /c[oó]digo de (seguridad|confirmaci[oó]n|verificaci[oó]n)|clave temporal|olvido de contraseña|\bOTP\b/i;
const SECRETO_TEXTO = /c[oó]digo de activaci[oó]n banca|(c[oó]digo|clave|contraseña|\bOTP\b|\bPIN\b)[^.]{0,120}?\bes\s*:?\s*(?=[A-Z]*\d)[A-Z0-9]{4,10}\b/i;
const IGNORABLE =
  /\b(ingreso|inicio de sesi[oó]n|acceso|cambio (?:de )?clave|nuevo beneficiario|creaci[oó]n de contacto|visualizado los datos|bloqueo|desbloqueo)\b/i;

/** Avisos sin movimiento que se reconocen por el asunto. */
const ASUNTO_INFORMATIVO =
  /ya puedes usar apple pay|vinculaci[oó]n|cambio de generador|reseteo de preguntas|olvido de usuario|confirmaci[oó]n de contrataci[oó]n|reactivaci[oó]n|: certificado$|contrataci[oó]n de\s+(?:dep[oó]sito a plazo|ahorro programado)|^primer cr[eé]dito con/i;
/**
 * Hablan de dinero, pero el movimiento llega en otro aviso: contarlos lo duplicaría.
 * JEP anuncia la renovación de la tarjeta días antes de cobrarla, y confirma después que un envío a otro banco se procesó.
 */
const SIN_MOVIMIENTO_PROPIO =
  /se procederá a debitar|TRANSFERENCIA INTERBANCARIA ACREDITADA .*Institución Beneficiaria:.*ha sido procesada correctamente|se activó el canal de origen/i;

function busca(t: string, re: string): RegExpMatchArray | null {
  return t.match(new RegExp(re, 'i'));
}
function limpia(s: string | undefined | null): string | null {
  const r = (s ?? '').replace(/^[\s:.-]+|[\s-]+$/g, '').trim();
  return r === '' ? null : r;
}

/** Un nombre o un concepto más largo que esto es texto del correo que se coló: mejor dejarlo vacío. */
const LARGO_MAXIMO = 120;
const corto = (s: string | null | undefined): string | null => (s && s.length <= LARGO_MAXIMO ? s : null);
const parteCorta = (p: Parte | null | undefined): Parte | null =>
  p ? { nombre: corto(p.nombre), cuenta: p.cuenta, entidad: corto(p.entidad) } : null;

type Datos = Partial<Movimiento> & { monto: string | undefined; cuando: string | undefined; costo?: string };

function arma(entidad: Entidad, plantilla: string, tipo: Tipo, d: Datos): Lectura {
  const c = d.monto ? centavos(d.monto) : null;
  const f = d.cuando ? fechaHora(d.cuando) : null;
  // Sin monto o sin fecha no se inventa nada: se deja para revisión.
  if (c === null || f === null) return { clase: 'desconocido', entidad };
  return {
    clase: 'movimiento',
    movimiento: {
      entidad, plantilla, tipo, centavos: c,
      costoCentavos: d.costo ? (centavos(d.costo) ?? 0) : 0,
      fecha: f.fecha, hora: f.hora,
      comercio: corto(d.comercio), cuenta: d.cuenta ?? null,
      origen: parteCorta(d.origen), destino: parteCorta(d.destino),
      referencia: d.referencia ?? null, concepto: corto(d.concepto),
    },
  };
}

function jep(asunto: string, t: string): Lectura | null {
  let m = busca(t, `informa que el ${FH} efectuó una transacción en (.+?) de ${NUM}`);
  if (m) return arma('jep', 'jep-compra', 'compra', { monto: m[4], cuando: m[1] + m[2], comercio: limpia(m[3]) });

  m = busca(t, `informa que el ${FH} efectuó un retiro en cajero automático de ${NUM}`);
  if (m) return arma('jep', 'jep-retiro', 'retiro', { monto: m[3], cuando: m[1] + m[2] });

  m = busca(t, `informa que el ${FH} efectuó un depósito en cajero automático de ${NUM}`);
  if (m) return arma('jep', 'jep-deposito', 'deposito', { monto: m[3], cuando: m[1] + m[2] });

  m = busca(t, `informa que el ${FH} se debitó ${NUM} de la cuenta de ahorros (\\S+) por consumos en el exterior`);
  if (m) return arma('jep', 'jep-exterior', 'cargo', { monto: m[3], cuando: m[1] + m[2], cuenta: m[4], concepto: 'Consumos en el exterior' });

  m = busca(t, `informa que el ${FH} se debitó ${NUM} de la cuenta de ahorros (\\S+) por renovación del servicio anual`);
  if (m) return arma('jep', 'jep-renovacion', 'cargo', { monto: m[3], cuando: m[1] + m[2], cuenta: m[4], concepto: 'Renovación anual de tarjeta de débito' });

  m = busca(t, `se ha realizado un REVERSO por un consumo de ${NUM},? ${FH} en (.+?)\\s*(?:Usted puede revisar|$)`);
  if (m) return arma('jep', 'jep-reverso', 'compra_anulada', { monto: m[1], cuando: m[2] + m[3], comercio: limpia(m[4]) });

  if (/Notificación de (Transferencia|JEPFaster)/i.test(t)) {
    const o = busca(t, String.raw`Cuenta de origen:\s*(?:Alias:.*?)?Nombre:\s*(.*?)\s*Número de cuenta:\s*(\S+)`);
    const d = busca(t, String.raw`Cuenta destino:\s*(?:Alias:.*?)?Nombre:\s*(.*?)\s*Número de cuenta:\s*(\S+)(?:\s*Tipo de cuenta:\s*\S+)?(?:\s*Institución financiera:\s*(.*?)\s*Concepto:)?`);
    return arma('jep', /JEPFaster/i.test(t) ? 'jep-faster' : 'jep-transferencia', 'transferencia', {
      monto: busca(t, `Monto:\\s*${NUM}`)?.[1],
      costo: busca(t, `Costo de transacción:\\s*${NUM}`)?.[1],
      cuando: busca(t, `Fecha:\\s*(${FH})`)?.[1],
      origen: o && { nombre: limpia(o[1]), cuenta: o[2], entidad: null },
      destino: d && { nombre: limpia(d[1]), cuenta: d[2], entidad: limpia(d[3]) },
      referencia: busca(t, String.raw`No\.\s*([A-Z]{2}\w+)`)?.[1] ?? null,
      concepto: limpia(busca(t, String.raw`Concepto:\s*(.*?)\s*Transferencia realizada`)?.[1]),
    });
  }

  if (/^JEPFAST:/i.test(t)) {
    // Los dos nombres vienen juntos; el concepto los repite separados por "/".
    const n = busca(t, String.raw`CONCEPTO:\s*JEPFASTER-(.+?)\s*\/\s*(.+?)\s*(?:\/\s*(.*?)\s*)?(?:Máquina IP|Fecha):`);
    return arma('jep', 'jep-fast', 'transferencia', {
      monto: busca(t, `VALOR:\\s*${NUM}`)?.[1],
      cuando: busca(t, `Fecha:\\s*(${FH})`)?.[1],
      origen: { nombre: limpia(n?.[1]), cuenta: null, entidad: null },
      destino: { nombre: limpia(n?.[2]), cuenta: null, entidad: null },
      referencia: busca(t, String.raw`#\s*([A-Z]{2}\w+)`)?.[1] ?? null,
      concepto: limpia(n?.[3]),
    });
  }

  if (/COMPROBANTE DE PAGO DE SERVICIOS/i.test(t)) {
    return arma('jep', 'jep-servicio', 'pago_servicio', {
      monto: busca(t, `Valor Pagado:\\s*${NUM}`)?.[1],
      costo: busca(t, `Valor Comisión:\\s*${NUM}`)?.[1],
      cuando: busca(t, `Fecha:\\s*(${FH})`)?.[1],
      cuenta: busca(t, String.raw`No\. de Cuenta:\s*(\S+)`)?.[1] ?? null,
      comercio: limpia(asunto.replace(/^PAGO EXITOSO/i, '')),
      referencia: busca(t, String.raw`#\s*([A-Z]{2}\w+)`)?.[1] ?? null,
    });
  }

  if (/Orden de Cobro Interbancario/i.test(t)) {
    return arma('jep', 'jep-cobro', 'cobro', {
      monto: busca(t, `Valor Pagado:\\s*${NUM}`)?.[1],
      costo: busca(t, `Valor Comisión:\\s*${NUM}`)?.[1],
      cuando: busca(t, `Fecha:\\s*(${FH})`)?.[1],
      cuenta: busca(t, String.raw`Nº de Cuenta:\s*(\S+)`)?.[1] ?? null,
      comercio: limpia(busca(t, String.raw`Nombre Empresa:\s*(.*?)\s*Titular`)?.[1]),
      referencia: busca(t, String.raw`Nº\s*#\s*(\d+)`)?.[1] ?? null,
    });
  }
  return null;
}

function pichincha(t: string): Lectura | null {
  if (/TARJETAS DE DÉBITO Pago exitoso/i.test(t)) {
    return arma('pichincha', 'pichincha-debito', 'compra', {
      monto: busca(t, `Monto\\s*${NUM}`)?.[1],
      cuando: busca(t, String.raw`El día (\d{2}\/\d{2}\/\d{4}) a la\(s\) (\d{2}:\d{2})`)?.slice(1, 3).join(' '),
      comercio: limpia(busca(t, String.raw`Comercio\s+(.*?)\s*Fecha\s`)?.[1]),
      cuenta: busca(t, String.raw`Número de tarjeta\s*(\S+)`)?.[1] ?? null,
    });
  }

  // Plantilla nueva: "Transferencia exitosa ... te compartimos el detalle".
  let m = busca(t, String.raw`te compartimos el detalle\.\s*Monto:\s*${NUM}\s*Cuenta de origen:\s*(\S+)\s*Beneficiario:\s*(.*?)\s*Cuenta destino:\s*(\S+)\s*Fecha:\s*(${FH})\s*Concepto:\s*(.*?)\s*Nro comprobante:\s*(\d+)`);
  if (m) return arma('pichincha', 'pichincha-transferencia-3', 'transferencia', {
    monto: m[1], cuando: m[5], referencia: m[9], concepto: limpia(m[8]),
    origen: { nombre: null, cuenta: m[2], entidad: null },
    destino: { nombre: limpia(m[3]), cuenta: m[4], entidad: null },
  });

  // Plantilla en columnas: primero salen los títulos y luego los valores.
  m = busca(t, String.raw`Detalle de la transacción\s*Monto:\s*Concepto:?\s*${NUM}\s*(.*?)\s*Cuenta de origen\s*Número de cuenta:\s*(\S+)\s*Cuenta destino\s*Nombre:\s*Número de cuenta:\s*(.*?)\s*(X+\d+)\s*Documento:\s*Fecha:\s*(\d+)\s*(${FH})`);
  if (m) return arma('pichincha', 'pichincha-transferencia-2', 'transferencia', {
    monto: m[1], cuando: m[7], referencia: m[6], concepto: limpia(m[2]),
    origen: { nombre: null, cuenta: m[3], entidad: null },
    destino: { nombre: limpia(m[4]), cuenta: m[5], entidad: null },
  });

  // Copia para quien recibe. Si se mandó dinero a sí mismo, el otro aviso ya lo cuenta.
  const ordenante = limpia(busca(t, String.raw`Nombre del ordenante:\s*(.*?)\s*Identificación`)?.[1]);
  if (ordenante && /La transferencia se realizó con éxito/i.test(t)) {
    const recibe = limpia(busca(t, String.raw`^(.*?)\s*Tu \S+ termina en`)?.[1]);
    const clave = (s: string) => s.toLowerCase().split(' ').sort().join(' ');
    if (recibe && clave(recibe) === clave(ordenante)) return { clase: 'ignorado', entidad: 'pichincha' };
    return arma('pichincha', 'pichincha-recibida', 'transferencia', {
      monto: busca(t, `Monto:\\s*${NUM}`)?.[1],
      cuando: busca(t, `Fecha:\\s*(${FH})`)?.[1],
      referencia: busca(t, String.raw`Número de documento:\s*(\d+)`)?.[1] ?? null,
      concepto: limpia(busca(t, String.raw`Descripción:\s*(.*?)\s*Número de documento`)?.[1]),
      origen: { nombre: ordenante, cuenta: busca(t, String.raw`Cuenta de origen:\s*(\S+)`)?.[1] ?? null, entidad: null },
      destino: { nombre: recibe, cuenta: busca(t, String.raw`Cuenta acreditada:\s*(\S+)`)?.[1] ?? null, entidad: limpia(busca(t, String.raw`Banco destino:\s*(.*?)\s*Cuenta acreditada`)?.[1]) },
    });
  }

  // La plantilla de antes de mayo de 2026 trae los mismos datos con otros títulos.
  const esTarjeta = /Pago tarjeta de crédito/i.test(t);
  if (esTarjeta || /TRANSFERENCIA (Pago realizado|La transferencia solicitada)|Tu transferencia se realizó con éxito\.? Detalle/i.test(t)) {
    return arma('pichincha', esTarjeta ? 'pichincha-pago-tarjeta' : 'pichincha-transferencia-1',
      esTarjeta ? 'pago_tarjeta' : 'transferencia', {
        monto: busca(t, `Monto:\\s*${NUM}`)?.[1],
        cuando: busca(t, `Fecha:\\s*(${FH})`)?.[1],
        referencia: busca(t, String.raw`(?:Número de documento|Documento):\s*(\d+)`)?.[1] ?? null,
        concepto: limpia(busca(t, String.raw`(?:Descripción|Concepto):\s*(.*?)\s*Número de documento`)?.[1]),
        origen: { nombre: null, cuenta: busca(t, String.raw`Cuenta de origen:\s*(\S+)`)?.[1] ?? null, entidad: null },
        destino: {
          nombre: limpia(busca(t, String.raw`Nombre del beneficiario:\s*(.*?)\s*(?:Identificación|Monto:)`)?.[1]),
          cuenta: busca(t, String.raw`(?:Cuenta acreditada|Tarjeta a acreditarse|Tarjeta acreditada):\s*(\S+)`)?.[1] ?? null,
          entidad: limpia(busca(t, String.raw`Banco destino:\s*(.*?)\s*(?:Cuenta acreditada|Tarjeta a)`)?.[1]),
        },
      });
  }
  return null;
}

function diners(e: 'diners' | 'titanium', t: string): Lectura | null {
  let m = busca(t, String.raw`Tarjeta terminada en\s*(\d+)\s*Fecha\s*(${FH})\s*Establecimiento\s*(.*?)\s*Valor\s*${NUM}`);
  if (m) return arma(e, 'diners-compra', 'compra', { monto: m[6], cuando: m[2], comercio: limpia(m[5]), cuenta: m[1] });

  m = busca(t, String.raw`La compra realizada con tu .*?(\d{3,4}) por un monto de ${NUM} el (${FH}) en (.*?) ha sido anulada`);
  if (m) return arma(e, 'diners-anulacion', 'compra_anulada', { monto: m[2], cuando: m[3], comercio: limpia(m[6]), cuenta: m[1] });

  m = busca(t, String.raw`Monto recibido:\s*${NUM}\s*Fecha de pago:\s*(${FH})`);
  if (m) return arma(e, 'diners-pago', 'pago_tarjeta_recibido', { monto: m[1], cuando: m[2] });
  return null;
}

function jardinAzuayo(asunto: string, t: string): Lectura | null {
  let m = busca(t, String.raw`Su retiro en el Cajero Automático (.*?), por el valor de ${NUM} sobre su Cuenta de Ahorros No\.\s*(\S+) ha sido realizado con éxito`);
  const fechaCajero = busca(t, `Fecha y hora:\\s*(${FH})`)?.[1];
  if (m) return arma('jardin_azuayo', 'ja-retiro', 'retiro', { monto: m[2], cuando: fechaCajero, comercio: limpia(m[1]), cuenta: m[3] });

  m = busca(t, String.raw`Su RETIRO mediante Cajero Automático (.*?), por el valor de ${NUM} sobre su Cuenta de Ahorros No\.\s*(\S+) No pudo ser procesado`);
  if (m) return arma('jardin_azuayo', 'ja-retiro-fallido', 'retiro_fallido', { monto: m[2], cuando: fechaCajero, comercio: limpia(m[1]), cuenta: m[3] });

  m = busca(t, String.raw`Usted (realizó|recibió) una transacción de ${NUM} en el Corresponsal Solidario.*?ubicado en (.*?)\.\s*Fecha:\s*(${FH})`);
  if (m) {
    const entra = m[1].toLowerCase() === 'recibió';
    return arma('jardin_azuayo', 'ja-corresponsal', entra ? 'corresponsal_recibido' : 'corresponsal', {
      monto: m[2], cuando: m[4], comercio: limpia(m[3]),
      concepto: limpia(busca(t, String.raw`Tipo de Transacción:\s*(.*?)\s*Número de referencia`)?.[1]),
      referencia: busca(t, String.raw`Número de referencia:\s*(\d+)`)?.[1] ?? null,
    });
  }

  if (/Su pago de servicios se realizó con éxito/i.test(t)) {
    return arma('jardin_azuayo', 'ja-servicio', 'pago_servicio', {
      monto: busca(t, `Total pagado:\\s*${NUM}`)?.[1],
      cuando: busca(t, `Fecha y hora de pago:\\s*(${FH})`)?.[1],
      comercio: limpia(busca(t, String.raw`Institución:\s*(.*?)\s*(?:-{5,}|Cuenta origen:)`)?.[1]),
      cuenta: busca(t, String.raw`Cuenta origen:\s*(\S+)`)?.[1] ?? null,
      referencia: busca(t, String.raw`Número de comprobante:\s*(\d+)`)?.[1] ?? null,
    });
  }

  if (/transferencia/i.test(asunto)) {
    const parte = (cuenta: string, dueno: string, fin: string): Parte => ({
      cuenta: busca(t, String.raw`Cuenta (?:de )?${cuenta}:\s*(\S+)`)?.[1] ?? null,
      nombre: limpia(busca(t, String.raw`${dueno}:\s*(.*?)\s*${fin}`)?.[1]),
      entidad: null,
    });
    const recibida = /Usted ha recibido una transferencia/i.test(t);
    const pagos = /Monto de la transferencia:/i.test(t);
    return arma('jardin_azuayo', recibida ? 'ja-transferencia-recibida' : pagos ? 'ja-pagos' : 'ja-transferencia', 'transferencia', {
      monto: busca(t, `Monto(?: de la transferencia)?:\\s*${NUM}`)?.[1],
      costo: busca(t, `Costo(?: de la transferencia)?:\\s*${NUM}`)?.[1],
      // La transferencia recibida por "Pagos" solo trae la fecha del encabezado.
      cuando: (busca(t, `Fecha y hora:\\s*(${FH})`) ?? busca(t, `Fecha:\\s*(${FH})`))?.[1],
      referencia: busca(t, String.raw`Número de comprobante:\s*(\d+)`)?.[1] ?? null,
      concepto: limpia(busca(t, String.raw`Observación:\s*(.*?)\s*(?:Fecha y hora|Cuenta de origen):`)?.[1]),
      origen: parte('origen', 'Propietario cuenta origen', String.raw`(?:-{5,}|Cuenta destino:)`),
      destino: parte('destino', String.raw`Beneficiario cta\. destino`, String.raw`(?:-{5,}|Monto de la|Dispositivo:|Transacción:|Producto:|Número de comprobante:|Conocedor de las penas|Si usted|$)`),
    });
  }
  return null;
}

export function direccion(de: string): string {
  return (de.match(/<([^<>]+)>\s*$/)?.[1] ?? de).trim().toLowerCase();
}

export function leer(a: Aviso): Lectura {
  const de = direccion(a.de);
  const entidad = REMITENTES[de];
  if (!entidad) return { clase: 'ajeno' };
  const t = normalizar(a.texto);
  if (SECRETO_ASUNTO.test(a.asunto) || SECRETO_TEXTO.test(t)) return { clase: 'secreto' };

  if (de === 'documentoselectronicos@pichincha.com' || de === 'info@e-facturacioninterdin.com') {
    if (!/estado de cuenta|estado cuenta/i.test(a.asunto)) return { clase: 'desconocido', entidad };
    return { clase: 'estado_cuenta', entidad: /titanium/i.test(a.asunto) ? 'titanium' : entidad };
  }

  const r =
    entidad === 'jep' ? jep(a.asunto, t)
    : entidad === 'pichincha' ? pichincha(t)
    : entidad === 'jardin_azuayo' ? jardinAzuayo(a.asunto, t)
    : diners(entidad, t);
  if (r) return r;
  return ASUNTO_INFORMATIVO.test(a.asunto) || SIN_MOVIMIENTO_PROPIO.test(t) || IGNORABLE.test(a.asunto) || IGNORABLE.test(t.slice(0, 400))
    ? { clase: 'ignorado', entidad }
    : { clase: 'desconocido', entidad };
}

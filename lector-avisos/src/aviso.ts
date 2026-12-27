// Corre dentro del teléfono: solo lenguaje estándar, sin nada propio de Node ni del navegador.
import { direccion, leer, type Lectura, type Movimiento } from './lector.ts';
import { htmlATexto } from './texto.ts';

/** Un correo ya abierto por `gmail/Codigo.gs`. */
export interface AvisoGmail {
  /** Id del correo en Gmail: no se repite y sirve de huella. */
  id: string;
  de: string;
  asunto: string;
  html: string;
  texto: string;
  /** Lo que Gmail anotó al recibirlo (cabecera Authentication-Results). */
  autenticacion: string;
}

export interface Almacen {
  /** Debe ser única por persona + huella y devolver false si ya existía. */
  guardarMovimiento(persona: string, huella: string, m: Movimiento): Promise<boolean>;
  /** Solo remitente y asunto: nunca el contenido. */
  guardarPorRevisar(persona: string, huella: string, a: { de: string; asunto: string }): Promise<void>;
}

export type Autenticidad = 'ok' | 'fallo' | 'desconocida';
export type Resultado = 'guardado' | 'repetido' | 'no_autentico' | Exclude<Lectura['clase'], 'movimiento'>;

export function autenticidad(anotacion: string, de: string): Autenticidad {
  if (!/^mx\.google\.com\s*;/i.test(anotacion)) return 'desconocida';
  const dmarc = anotacion.match(/\bdmarc=(\w+)/i)?.[1].toLowerCase();
  if (dmarc === 'pass') return 'ok';
  if (dmarc === 'fail') return 'fallo';
  // Sin DMARC: vale una firma DKIM del mismo dominio que figura como remitente.
  const dominio = direccion(de).split('@')[1];
  for (const m of anotacion.matchAll(/\bdkim=pass\s[^;]*?header\.(?:i|d)=[^@\s;]*@?([\w.-]+)/gi)) {
    const firma = m[1].toLowerCase();
    if (dominio && (dominio === firma || dominio.endsWith(`.${firma}`))) return 'ok';
  }
  return 'desconocida';
}

/** Lee un aviso y guarda su movimiento. Si Gmail no confirma que lo envió el banco, no guarda nada. */
export async function procesarAviso(a: AvisoGmail, persona: string, almacen: Almacen): Promise<Resultado> {
  if (autenticidad(a.autenticacion, a.de) !== 'ok') return 'no_autentico';
  const r = leer({ de: a.de, asunto: a.asunto, texto: a.html ? htmlATexto(a.html) : a.texto });
  if (r.clase === 'movimiento') return (await almacen.guardarMovimiento(persona, a.id, r.movimiento)) ? 'guardado' : 'repetido';
  if (r.clase === 'desconocido') await almacen.guardarPorRevisar(persona, a.id, { de: direccion(a.de), asunto: a.asunto });
  return r.clase;
}

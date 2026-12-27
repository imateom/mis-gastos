// Corre dentro del teléfono: solo usa `fetch`, que existe en Android, en iPhone y en la web.
import type { AvisoGmail } from './aviso.ts';

export interface Fuente { direccion: string; clave: string }
export interface Recogida { avisos: AvisoGmail[]; cursor: string; faltan: boolean }

export type CodigoError = 'direccion' | 'clave' | 'google' | 'version';

/** `clave`, `direccion` y `version` los arregla la persona; `google` suele pasar solo y se reintenta. */
export class ErrorAlRecoger extends Error {
  codigo: CodigoError;
  constructor(codigo: CodigoError, mensaje: string) {
    super(mensaje);
    this.codigo = codigo;
  }
}

const DIRECCION = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
const ESPERA = 2 * 60 * 1000;

/** Llama al programa de Gmail y devuelve su respuesta. */
export async function llamar(fuente: Fuente, pedido: object, pedir: typeof fetch): Promise<Record<string, unknown>> {
  const direccion = fuente.direccion.trim();
  // Solo Google: así la clave no puede acabar en otro sitio por un error al copiar.
  if (!DIRECCION.test(direccion)) throw new ErrorAlRecoger('direccion', 'La dirección debe empezar por https://script.google.com/macros/s/ y terminar en /exec.');

  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), ESPERA);
  let texto: string;
  try {
    // Texto simple y sin cabeceras propias: con otra cosa el navegador pregunta antes (CORS) y Google no contesta.
    const r = await pedir(direccion, {
      method: 'POST', redirect: 'follow', credentials: 'omit', signal: control.signal,
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ clave: fuente.clave.trim(), ...pedido }),
    });
    if (/^https:\/\/accounts\.google\.com\//.test(r.url))
      throw new ErrorAlRecoger('direccion', 'El programa pide iniciar sesión. Al publicarlo, el acceso debe ser "Cualquier usuario".');
    if (r.status === 404) throw new ErrorAlRecoger('direccion', 'Google no encuentra el programa en esa dirección.');
    if (!r.ok) throw new ErrorAlRecoger('google', `Google respondió ${r.status}.`);
    texto = await r.text();
  } catch (e) {
    if (e instanceof ErrorAlRecoger) throw e;
    // El navegador no distingue estar sin internet de un programa mal publicado.
    throw new ErrorAlRecoger('google', 'No se pudo hablar con Google. Revisa tu conexión y, si sigue igual, cómo está publicado el programa.');
  } finally {
    clearTimeout(reloj);
  }

  let d: Record<string, unknown> | null;
  try { d = JSON.parse(texto); } catch { throw new ErrorAlRecoger('google', 'Google respondió con una página de error.'); }
  if (d?.error === 'clave') throw new ErrorAlRecoger('clave', 'La clave no es correcta.');
  return d ?? {};
}

/**
 * Pide a `gmail/Codigo.gs` los avisos que siguen al cursor.
 * Con cursor null empieza de cero en `desde` (AAAA-MM-DD) o, si no se indica, hace 30 días.
 * Guarda el cursor solo después de procesar los avisos; si algo falla, repite con el anterior.
 */
export async function recoger(
  fuente: Fuente, cursor: string | null, desde: string | null = null, pedir: typeof fetch = fetch,
): Promise<Recogida> {
  const d = await llamar(fuente, { cursor, desde }, pedir);
  if (!Array.isArray(d.avisos) || typeof d.cursor !== 'string') throw new ErrorAlRecoger('google', 'El programa de Gmail falló al leer los avisos.');
  return { avisos: d.avisos as AvisoGmail[], cursor: d.cursor, faltan: d.faltan === true };
}

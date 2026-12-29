/**
 * Lee los avisos directamente de Gmail, con el permiso de solo lectura que la persona dio en Google.
 * Hace lo mismo que `lector-avisos/gmail/Codigo.gs`, con el mismo cursor, pero dentro del teléfono y sin programa que instalar.
 */
import type { AvisoGmail } from '../../lector-avisos/src/aviso.ts';
import { REMITENTES } from '../../lector-avisos/src/lector.ts';

const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me/';
/** Los correos con códigos ni siquiera se piden. */
const SIN = ['código de seguridad', 'código de confirmación', 'código de verificación', 'clave temporal', 'OTP', 'Ingreso con éxito', 'Inicio Sesión'];
const DIA = 86_400_000, MAXIMO = 40, A_LA_VEZ = 8, ESPERAS = [1000, 3000, 9000, 27000], LIMITE = 60_000;

/** Google ya no acepta el permiso guardado: la persona tiene que tocar el botón otra vez. */
export class FaltaPermiso extends Error {
  codigo = 'permiso';
  /** Si pasó algo más que el vencimiento normal, se le explica a la persona. */
  explica: boolean;
  constructor(m?: string) { super(m ?? 'Toca el botón para traer tus movimientos nuevos.'); this.explica = !!m; }
}

interface Parte { mimeType?: string; filename?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: Parte[] }
interface Cursor { desde: number; hasta: number; vistos: Record<string, number> }
const dormir = (ms: number) => new Promise<void>((si) => setTimeout(si, ms));

export async function pedirGmail<R>(ruta: string, permiso: string, pedir: typeof fetch = fetch, esperar = dormir): Promise<R> {
  for (let i = 0; ; i++) {
    let r: Response;
    try {
      r = await pedir(BASE + ruta, { headers: { authorization: `Bearer ${permiso}` }, credentials: 'omit', signal: AbortSignal.timeout(LIMITE) });
      if (r.ok) return await r.json() as R;
    } catch { throw Object.assign(new Error('No se pudo hablar con Google. Revisa tu conexión.'), { codigo: 'google' }); }
    if (r.status === 401) throw new FaltaPermiso();
    const falla = await r.text().catch(() => '');
    if ((r.status === 429 || r.status >= 500 || /rateLimitExceeded|RATE_LIMIT/i.test(falla)) && i < ESPERAS.length) { await esperar(ESPERAS[i]); continue; }
    if (/accessNotConfigured|SERVICE_DISABLED/.test(falla)) throw new Error('La conexión con Google todavía no está lista: falta activar la API de Gmail.');
    if (/insufficient/i.test(falla)) throw new FaltaPermiso('Falta el permiso para leer tu correo. Toca el botón otra vez y deja marcada la casilla de Gmail.');
    throw new Error(`Google respondió ${r.status}. Intenta más tarde.`);
  }
}

const letrasDe = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
function aLetras(b: Uint8Array, juego: string): string {
  try { return new TextDecoder(juego).decode(b); } catch { return new TextDecoder().decode(b); }
}
const direccion = (v: string) => (v.match(/<([^<>]+)>\s*$/)?.[1] ?? v).trim().toLowerCase();
/** La primera con ese nombre: Gmail pone su anotación arriba y las de abajo pudo escribirlas el remitente. */
const cabecera = (p: Parte, nombre: string) =>
  p.headers?.find((h) => h.name.toLowerCase() === nombre.toLowerCase())?.value.replace(/\s+/g, ' ').trim() ?? '';

/** Primer texto del tipo pedido, sin imágenes ni archivos adjuntos. */
function cuerpo(p: Parte, tipo: string): string {
  if (p.mimeType === tipo && !p.filename && p.body?.data) return aLetras(letrasDe(p.body.data), cabecera(p, 'Content-Type').match(/charset="?([\w-]+)/i)?.[1] ?? 'utf-8');
  for (const x of p.parts ?? []) { const t = cuerpo(x, tipo); if (t) return t; }
  return '';
}

/** Asuntos escritos como =?UTF-8?Q?...?=, por si Gmail los entrega sin abrir. */
const descifrar = (s: string) => s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([\w-]+)\?([bq])\?([^?]*)\?=/gi, (_, juego: string, modo: string, dato: string) =>
  aLetras(/b/i.test(modo) ? letrasDe(dato) : Uint8Array.from(dato.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_x, h: string) => String.fromCharCode(parseInt(h, 16))), (c) => c.charCodeAt(0)), juego));

export const correoDe = async (permiso: string, pedir?: typeof fetch) => (await pedirGmail<{ emailAddress: string }>('profile', permiso, pedir)).emailAddress.toLowerCase();

/** Los avisos que siguen al cursor. Con null empieza en `desde` (AAAA-MM-DD) o hace 30 días. */
export async function leerGmail(permiso: string, cursor: string | null, desde: string | null, pedir: typeof fetch = fetch, esperar = dormir): Promise<{ avisos: AvisoGmail[]; cursor: string; faltan: boolean }> {
  const c: Cursor = cursor ? JSON.parse(cursor) : { desde: desde ? Date.parse(`${desde}T00:00:00-05:00`) : Date.now() - 30 * DIA, hasta: 0, vistos: {} };
  // Mira un día atrás por si un correo apareció tarde.
  const q = `from:(${Object.keys(REMITENTES).join(' OR ')}) after:${Math.floor(Math.max(c.desde, c.hasta - DIA) / 1000)}${SIN.map((s) => ` -subject:"${s}"`).join('')}`;
  const ids: string[] = [];
  let pagina: string | undefined;
  do {
    const r: { messages?: { id: string }[]; nextPageToken?: string } = await pedirGmail(`messages?${new URLSearchParams({ q, maxResults: '500', ...(pagina ? { pageToken: pagina } : {}) })}`, permiso, pedir, esperar);
    for (const m of r.messages ?? []) ids.push(m.id);
    pagina = r.nextPageToken;
  } while (pagina);
  const nuevos = ids.reverse().filter((id) => !(id in c.vistos)), van = nuevos.slice(0, MAXIMO), avisos: AvisoGmail[] = [];
  for (let i = 0; i < van.length; i += A_LA_VEZ) {
    const grupo = await Promise.all(van.slice(i, i + A_LA_VEZ).map((id) => pedirGmail<{ id: string; internalDate: string; payload: Parte }>(`messages/${id}?format=full`, permiso, pedir, esperar)));
    for (const m of grupo) {
      const de = direccion(cabecera(m.payload, 'From')), cuando = Number(m.internalDate);
      if (Object.hasOwn(REMITENTES, de)) {
        const html = cuerpo(m.payload, 'text/html');
        avisos.push({ id: m.id, de, asunto: descifrar(cabecera(m.payload, 'Subject')), html, texto: html ? '' : cuerpo(m.payload, 'text/plain'), autenticacion: cabecera(m.payload, 'Authentication-Results') });
      }
      c.vistos[m.id] = cuando;
      c.hasta = Math.max(c.hasta, cuando);
    }
  }
  for (const id of Object.keys(c.vistos)) if (c.vistos[id] < c.hasta - 2 * DIA) delete c.vistos[id];
  return { avisos, cursor: JSON.stringify(c), faltan: van.length < nuevos.length };
}

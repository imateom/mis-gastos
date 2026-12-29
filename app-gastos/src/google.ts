/**
 * El permiso de solo lectura de Gmail. Dura una hora y vive solo en memoria.
 * En el APK lo entrega Android, y después de la primera vez ya no pregunta. En la web hay que ir a la página de Google y volver.
 */
import type { Llave } from '../nucleo/boveda';
import { FaltaPermiso, correoDe } from '../nucleo/gmail';
import { capacitor, esApk } from './navegador';

/** Identifica a la app ante Google; es público. Vacío: la app no ofrece el botón. */
const ID = process.env.EXPO_PUBLIC_GOOGLE_ID ?? '';
const ALCANCE = 'https://www.googleapis.com/auth/gmail.readonly', PAGINA = 'https://accounts.google.com/o/oauth2/v2/auth';
export const hayGoogle = () => !!ID;

/** Lo que espera mientras la persona está en la página de Google. Con la llave no hace falta entrar otra vez al volver. */
export interface Vuelta { estado: string; hasta: number; llave: Llave; conectar: { desde: string } | null }

let permiso: { valor: string; vence: number } | null = null;
export const permisoVigente = () => !!permiso && permiso.vence > Date.now();
export const olvidarPermiso = () => { permiso = null; };
const nativo = <R,>(metodo: string, o: unknown = {}) => capacitor()!.nativePromise<R>('Google', metodo, o);

/** Sin molestar a la persona. Si no se puede, `FaltaPermiso`. */
export async function permisoListo(correo: string | null): Promise<string> {
  if (permiso && permisoVigente()) return permiso.valor;
  if (esApk()) return delApk(correo, false);
  throw new FaltaPermiso();
}
/** Google avisó que ya no sirve: Android guarda una copia y hay que decirle que la tire. */
export async function descartarPermiso(): Promise<void> {
  const viejo = permiso?.valor;
  permiso = null;
  if (viejo && esApk()) await nativo('descartar', { permiso: viejo }).catch(() => {});
}
export async function delApk(correo: string | null, preguntar: boolean): Promise<string> {
  try {
    const r = await nativo<{ permiso: string }>('pedir', { correo, preguntar });
    // Android puede entregar uno ya empezado, así que se vuelve a pedir pronto.
    permiso = { valor: r.permiso, vence: Date.now() + 5 * 60000 };
    return r.permiso;
  } catch (e) {
    const codigo = (e as { code?: string }).code;
    if (codigo === 'PERMISO') throw new FaltaPermiso();
    throw new Error(codigo === 'CANCELADO' ? 'No se completó. Toca el botón otra vez y acepta el permiso.'
      : codigo === 'RED' ? 'No se pudo hablar con Google. Revisa tu conexión.' : 'Este teléfono no pudo conectar con Google. Revisa que tenga los servicios de Google actualizados.');
  }
}

const casa = () => new URL('.', location.href).href;
export function irAGoogle(estado: string, correo: string | null): void {
  location.assign(`${PAGINA}?${new URLSearchParams({
    client_id: ID, redirect_uri: casa(), response_type: 'token', scope: ALCANCE, state: estado,
    // La primera vez se elige la cuenta; después Google vuelve solo si la sesión sigue abierta.
    ...(correo ? { login_hint: correo } : { prompt: 'select_account' }),
  })}`);
}

/** Se lee una sola vez, al abrir, y se quita de la dirección para que no quede en el historial. */
const alAbrir = ((): URLSearchParams | null => {
  if (typeof location === 'undefined' || esApk()) return null;
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return null;
  history.replaceState(null, '', location.pathname);
  return h;
})();
export const vuelveDeGoogle = !!alAbrir;

/** Revisa la respuesta de Google contra lo que se pidió. Devuelve el motivo si no hubo permiso. */
export function recibir(v: Vuelta | null): { propia: boolean; falla: string | null } {
  if (!alAbrir) return { propia: false, falla: null };
  if (!v || v.estado !== alAbrir.get('state') || v.hasta < Date.now())
    return { propia: false, falla: 'Google respondió en otra ventana o tardó demasiado. Si no estás en la app, cierra esta página y ábrela desde su ícono. Luego toca el botón otra vez.' };
  const valor = alAbrir.get('access_token');
  if (!valor) return { propia: true, falla: alAbrir.get('error') === 'access_denied' ? 'No se dio el permiso. Toca el botón otra vez cuando quieras.' : 'Google no pudo dar el permiso. Intenta otra vez.' };
  if (!alAbrir.get('scope')?.split(' ').includes(ALCANCE)) return { propia: true, falla: 'Falta el permiso para leer tu correo. Toca el botón otra vez y deja marcada la casilla de Gmail.' };
  permiso = { valor, vence: Date.now() + (Number(alAbrir.get('expires_in')) || 3600) * 1000 - 60000 };
  return { propia: true, falla: null };
}

/** El correo de quien dio el permiso. Si no es el de siempre, no se mezcla. */
export async function comprobarCorreo(valor: string, esperado: string | null): Promise<string> {
  const correo = await correoDe(valor);
  if (esperado && correo !== esperado) { olvidarPermiso(); throw new FaltaPermiso(`Elegiste ${correo}, pero tus movimientos vienen de ${esperado}. Toca el botón otra vez y elige esa cuenta.`); }
  return correo;
}

/** Lo que depende del navegador del teléfono. */
import { aTexto } from '../nucleo/boveda';

type Capacitor = { isNativePlatform(): boolean; nativePromise<R>(complemento: string, metodo: string, o: unknown): Promise<R> };
export const capacitor = () => (globalThis as { Capacitor?: Capacitor }).Capacitor;
/** Dentro del APK. */
export const esApk = () => !!capacitor()?.isNativePlatform();

export const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const instalada = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;

/** Abre el menú Compartir del teléfono; si no existe, descarga el archivo. false si la persona canceló. */
export async function compartir(nombre: string, contenido: string | Uint8Array<ArrayBuffer>, tipo = 'application/json'): Promise<boolean> {
  const c = capacitor();
  if (c?.isNativePlatform()) {
    const { uri } = await c.nativePromise<{ uri: string }>('Filesystem', 'writeFile', typeof contenido === 'string'
      ? { path: nombre, data: contenido, directory: 'CACHE', encoding: 'utf8' } : { path: nombre, data: aTexto(contenido), directory: 'CACHE' });
    try { await c.nativePromise('Share', 'share', { title: nombre, files: [uri] }); return true; } catch { return false; }
  }
  const archivo = new File([contenido], nombre, { type: tipo });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return true; } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      throw new Error('El teléfono no dejó compartir el archivo. Intenta de nuevo.');
    }
  }
  const url = URL.createObjectURL(archivo), a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

export function elegirArchivo(): Promise<string | null> {
  return new Promise((si) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = '.json,application/json';
    i.onchange = () => { const f = i.files?.[0]; if (f) f.text().then(si, () => si(null)); else si(null); };
    i.addEventListener('cancel', () => si(null));
    i.click();
  });
}

/**
 * En iPhone, la app instalada a veces recibe menos alto que la pantalla (bugs.webkit.org 313800): abajo queda una
 * franja donde la página no puede dibujar y solo se ve el color de fondo. Aquí se le da el color de lo que está encima.
 */
export function pintarFondo(color: string): () => void {
  const antes = document.body.style.backgroundColor;
  for (const e of [document.documentElement, document.body]) e.style.backgroundColor = color;
  return () => { for (const e of [document.documentElement, document.body]) e.style.backgroundColor = antes; };
}

const enIphone = () => (navigator as { standalone?: boolean }).standalone === true;
/** Si falta alto abajo, la franja ya deja libre la zona de la barra de inicio del iPhone. */
export const faltaAlto = () => enIphone() && innerWidth < innerHeight && screen.height - innerHeight > 40;

/** El teclado del iPhone puede dejar la página encogida al cerrarse. Ocultarla y mostrarla obliga a medirla otra vez. */
export function cuidarAlto(): void {
  if (!enIphone()) return;
  let mayor = innerHeight;
  addEventListener('resize', () => { mayor = innerWidth < innerHeight ? Math.max(mayor, innerHeight) : mayor; });
  addEventListener('focusout', () => setTimeout(() => {
    const raiz = document.getElementById('root');
    if (!raiz || document.activeElement?.matches('input, textarea') || innerWidth > innerHeight || mayor - innerHeight <= 4) return;
    const lugares = [...raiz.querySelectorAll('*')].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e, e.scrollTop, e.scrollLeft] as const);
    raiz.style.display = 'none';
    void raiz.offsetHeight;
    raiz.style.display = '';
    for (const [e, y, x] of lugares) { e.scrollTop = y; e.scrollLeft = x; }
  }, 300));
}

/** Las ventanas abiertas, la última arriba. Atrás (el botón de Android o el gesto) cierra una antes de cambiar de pantalla. */
const ventanas: (() => void)[] = [];
let propios = 0;
export function alAbrirVentana(cerrar: () => void): () => void {
  if (process.env.EXPO_PUBLIC_DEMO === '1') return () => {};
  ventanas.push(cerrar);
  history.pushState(null, '');
  return () => {
    const i = ventanas.lastIndexOf(cerrar);
    if (i < 0) return; // la cerró Atrás
    ventanas.splice(i, 1);
    propios++;
    history.back();
  };
}
/** true si ese Atrás era de una ventana y la pantalla no debe cambiar. */
export function atrasDeVentana(): boolean {
  if (propios) { propios--; return true; }
  const cerrar = ventanas.pop();
  cerrar?.();
  return !!cerrar;
}

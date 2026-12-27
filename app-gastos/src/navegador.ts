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

import type { Datos } from './motor.ts';

/** Los datos cifrados con la contraseña de la persona. Es también el formato de la copia de seguridad. */
export interface Sellado { app: 'mis-gastos'; formato: 1; vueltas: number; sal: string; iv: string; datos: string }
export interface Llave { clave: CryptoKey; sal: string; vueltas: number }

const VUELTAS = 600_000;
export class ClaveIncorrecta extends Error { constructor() { super('La contraseña no es correcta.'); } }

const aTexto = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
const aBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function crearLlave(contrasena: string, sal = aTexto(crypto.getRandomValues(new Uint8Array(16))), vueltas = VUELTAS): Promise<Llave> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(contrasena.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  const clave = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: aBytes(sal), iterations: vueltas }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { clave, sal, vueltas };
}

export async function sellar(d: Datos, k: Llave): Promise<Sellado> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.clave, new TextEncoder().encode(JSON.stringify(d)));
  return { app: 'mis-gastos', formato: 1, vueltas: k.vueltas, sal: k.sal, iv: aTexto(iv), datos: aTexto(new Uint8Array(c)) };
}

export async function abrir(s: Sellado, contrasena: string): Promise<{ datos: Datos; llave: Llave }> {
  const llave = await crearLlave(contrasena, s.sal, s.vueltas);
  let claro: ArrayBuffer;
  try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: aBytes(s.iv) }, llave.clave, aBytes(s.datos)); } catch { throw new ClaveIncorrecta(); }
  return { datos: JSON.parse(new TextDecoder().decode(claro)) as Datos, llave };
}

export function leerCopia(texto: string): Sellado {
  try {
    const s = JSON.parse(texto) as Partial<Sellado>;
    if (s.app === 'mis-gastos' && s.formato === 1 && typeof s.vueltas === 'number' && s.vueltas >= 100_000 && s.vueltas <= 5_000_000 && [s.sal, s.iv, s.datos].every((x) => typeof x === 'string')) return s as Sellado;
  } catch { /* se responde abajo */ }
  throw new Error('Ese archivo no es una copia de Mis gastos.');
}

/** Guarda un solo registro. El número evita que dos ventanas abiertas se pisen los datos. */
export class Cajon {
  private n = 0;
  private abierta: Promise<IDBDatabase> | null = null;
  private base() {
    return (this.abierta ??= new Promise((si, no) => {
      const r = indexedDB.open('mis-gastos', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('caja'); };
      r.onsuccess = () => si(r.result);
      r.onerror = () => { this.abierta = null; no(new Error('Este navegador no deja guardar datos. Si estás en modo privado, sal de él.')); };
    }));
  }
  async leer(): Promise<Sellado | null> {
    const db = await this.base();
    return new Promise((si, no) => {
      const r = db.transaction('caja').objectStore('caja').get('datos');
      r.onsuccess = () => { this.n = r.result?.n ?? 0; si(r.result?.sellado ?? null); };
      r.onerror = () => no(r.error);
    });
  }
  async guardar(sellado: Sellado): Promise<void> {
    const db = await this.base();
    return new Promise((si, no) => {
      const t = db.transaction('caja', 'readwrite'), caja = t.objectStore('caja'), r = caja.get('datos');
      let otra = false;
      r.onsuccess = () => {
        if ((r.result?.n ?? 0) !== this.n) { otra = true; t.abort(); return; }
        caja.put({ n: this.n + 1, sellado }, 'datos');
      };
      t.oncomplete = () => { this.n++; si(); };
      t.onabort = () => no(new Error(otra ? 'La app está abierta en otra ventana. Cierra esta y sigue en la otra.' : 'No se pudo guardar. Revisa si queda espacio en el teléfono.'));
    });
  }
  async borrar(): Promise<void> {
    const db = await this.base();
    return new Promise((si, no) => {
      const t = db.transaction('caja', 'readwrite');
      t.objectStore('caja').delete('datos');
      t.oncomplete = () => { this.n = 0; si(); };
      t.onabort = () => no(t.error);
    });
  }
}

/**
 * Face ID o huella. No es solo una pantalla: el teléfono entrega un secreto únicamente después de reconocer a la persona,
 * y ese secreto descifra la llave de los datos. En la web es una llave de acceso (passkey) con la extensión PRF; en el APK, el almacén de llaves de Android.
 */
import { aBytes, aTexto, type Atajo } from '../nucleo/boveda';
import { capacitor, esApk, esIphone } from './navegador';

type Bytes = Uint8Array<ArrayBuffer>;
type Prf = { prf?: { enabled?: boolean; results?: { first?: BufferSource } } };

/** Android no dice a la app si la persona usa huella o rostro. */
export const nombreCara = () => (esIphone() ? 'Face ID' : 'huella o rostro');
const huella = <R,>(metodo: string, o: unknown = {}) => capacitor()!.nativePromise<R>('Huella', metodo, o);

export async function puedeCara(): Promise<boolean> {
  try {
    if (esApk()) return (await huella<{ si: boolean }>('disponible')).si;
    if (typeof PublicKeyCredential === 'undefined' || !(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return false;
    const puede = await (PublicKeyCredential as unknown as { getClientCapabilities?: () => Promise<Record<string, boolean>> }).getClientCapabilities?.();
    return puede?.['extension:prf'] !== false;
  } catch { return false; }
}

const azar = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const secretoDe = (c: PublicKeyCredential): Bytes | null => {
  const r = (c.getClientExtensionResults() as Prf).prf?.results?.first;
  return r ? new Uint8Array(ArrayBuffer.isView(r) ? r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength) as ArrayBuffer : r) : null;
};
const mensaje = (e: unknown): Error =>
  new Error((e as Error).name === 'NotAllowedError' || (e as Error).name === 'AbortError' ? 'No se completó. Intenta otra vez o usa tu contraseña.' : 'El teléfono no pudo usar este acceso. Entra con tu contraseña.');

async function pedirPasskey(id: Bytes, sal: Bytes): Promise<Bytes | null> {
  const c = await navigator.credentials.get({ publicKey: {
    challenge: azar(32), userVerification: 'required', timeout: 60000, allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }],
    extensions: { prf: { eval: { first: sal } } } as AuthenticationExtensionsClientInputs,
  } });
  return c ? secretoDe(c as PublicKeyCredential) : null;
}

export async function crearSecreto(): Promise<{ secreto: Bytes; credencial: string | null; sal: string | null }> {
  if (esApk()) {
    const secreto = azar(32);
    try { await huella('guardar', { secreto: aTexto(secreto) }); } catch { throw new Error('No se completó. Intenta otra vez.'); }
    return { secreto, credencial: null, sal: null };
  }
  const sal = azar(32);
  let id: Bytes, secreto: Bytes | null;
  try {
    const c = await navigator.credentials.create({ publicKey: {
      rp: { name: 'Mis gastos' }, user: { id: azar(16), name: 'Mis gastos', displayName: 'Mis gastos' }, challenge: azar(32), timeout: 60000,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
      extensions: { prf: { eval: { first: sal } } } as AuthenticationExtensionsClientInputs,
    } }) as PublicKeyCredential;
    id = new Uint8Array(c.rawId);
    // Algunos teléfonos solo entregan el secreto al usar la llave, no al crearla.
    secreto = secretoDe(c) ?? ((c.getClientExtensionResults() as Prf).prf?.enabled === false ? null : await pedirPasskey(id, sal));
  } catch (e) { throw mensaje(e); }
  if (!secreto) throw new Error('Este teléfono todavía no permite abrir datos cifrados así. En iPhone hace falta iOS 18 o mayor. Sigue usando tu contraseña.');
  return { secreto, credencial: aTexto(id), sal: aTexto(sal) };
}

export async function pedirSecreto(a: Atajo): Promise<Bytes> {
  if (!a.credencial || !a.salSecreto) {
    try { return aBytes((await huella<{ secreto: string }>('leer')).secreto); } catch (e) {
      throw new Error((e as { code?: string }).code === 'ANULADA' ? 'Cambiaron las huellas o el rostro de este teléfono. Entra con tu contraseña y vuelve a activar este acceso en Mi cuenta.' : 'No se completó. Intenta otra vez o usa tu contraseña.');
    }
  }
  let s: Bytes | null;
  try { s = await pedirPasskey(aBytes(a.credencial), aBytes(a.salSecreto)); } catch (e) { throw mensaje(e); }
  if (!s) throw new Error('El teléfono no pudo usar este acceso. Entra con tu contraseña.');
  return s;
}

/** En la web la llave de acceso queda en el llavero del teléfono, pero sin el atajo guardado ya no abre nada. */
export async function borrarSecreto(): Promise<void> {
  if (esApk()) await huella('borrar').catch(() => {});
}

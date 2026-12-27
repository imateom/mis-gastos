import { procesarAviso } from '../../lector-avisos/src/aviso';
import { programarReportes } from '../../lector-avisos/src/reportes';
import { recoger } from '../../lector-avisos/src/recoger';
import { Cajon, abrir, abrirCon, crearLlave, desenvolver, envolver, leerCopia, sellar, type Llave, type Sellado } from '../nucleo/boveda';
import { hoyEcuador } from '../nucleo/fechas';
import { borrarSecreto, crearSecreto, pedirSecreto, puedeCara } from './cara';
import { Motor, PERSONA, datosNuevos, type Datos, type Recoger } from '../nucleo/motor';

export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

const cajon = new Cajon();
const deGmail: Recoger = async (fuente, cursor, desde, almacen) => {
  const r = await recoger(fuente, cursor, desde);
  for (const a of r.avisos) await procesarAviso(a, PERSONA, almacen);
  return r;
};

/** Lo que terminaba de guardar la sesión anterior; nadie lee ni escribe antes de que acabe. */
let cerrando: Promise<void> = Promise.resolve();
let actual: { motor: Motor; llave: Llave | null } | null = null;

function poner(datos: Datos, llave: Llave | null) {
  const s: NonNullable<typeof actual> = {
    llave,
    motor: new Motor(datos, async (d) => { if (s.llave) await cajon.guardar(await sellar(d, s.llave)); },
      DEMO ? async (_f, c) => ({ cursor: c ?? '', faltan: false }) : deGmail,
      DEMO ? undefined : programarReportes),
  };
  actual = s;
}
export function motor(): Motor {
  if (!actual) throw new Error('Vuelve a entrar.');
  return actual.motor;
}

function revisaContrasena(c: string) {
  if (c.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
}

export const entrada = {
  hayDatos: async () => DEMO || !!(await cajon.leer()),
  async crear(nombre: string, contrasena: string) {
    if (nombre.trim().length < 3) throw new Error('Escribe tu nombre completo.');
    revisaContrasena(contrasena);
    await cerrando;
    const llave = await crearLlave(contrasena), datos = datosNuevos(nombre.trim());
    await cajon.guardar(await sellar(datos, llave));
    // Pide al teléfono que no borre los datos cuando le falte espacio.
    await navigator.storage?.persist?.().catch(() => false);
    poner(datos, llave);
  },
  async entrar(contrasena: string) {
    // Escrito así, los datos de ejemplo no viajan en la app de verdad.
    if (process.env.EXPO_PUBLIC_DEMO === '1') { poner((require('../nucleo/ejemplo') as typeof import('../nucleo/ejemplo')).datosDeEjemplo(hoyEcuador()), null); return; }
    await cerrando;
    const s = await cajon.leer();
    if (!s) throw new Error('No hay datos en este teléfono.');
    const { datos, llave } = await abrir(s, contrasena);
    poner(datos, llave);
  },
  async restaurar(texto: string, contrasena: string) {
    const s = leerCopia(texto), { datos, llave } = await abrir(s, contrasena);
    await cajon.guardar(s);
    await navigator.storage?.persist?.().catch(() => false);
    poner(datos, llave);
  },
  /** ¿Se puede entrar con Face ID o huella? Un atajo de otra contraseña ya no abre los datos. */
  async conCara(): Promise<boolean> {
    if (DEMO) return false;
    const [a, s] = [await cajon.leerAtajo(), await cajon.leer()];
    return !!a && !!s && a.sal === s.sal && a.vueltas === s.vueltas && (await puedeCara());
  },
  async entrarConCara() {
    await cerrando;
    const a = await cajon.leerAtajo(), s = await cajon.leer();
    if (!a || !s) throw new Error('Entra con tu contraseña.');
    const secreto = await pedirSecreto(a);
    let llave: Llave, datos: Datos;
    try { llave = await desenvolver(a, secreto); datos = await abrirCon(s, llave); } catch { throw new Error('Entra con tu contraseña y vuelve a activar este acceso en Mi cuenta.'); }
    poner(datos, llave);
  },
  salir() { if (actual) cerrando = actual.motor.cerrar(); actual = null; },
};

export async function cambiarContrasena(antes: string, nueva: string) {
  if (DEMO) throw new Error('La demostración no guarda contraseñas.');
  revisaContrasena(nueva);
  const yo = actual;
  if (!yo) throw new Error('Vuelve a entrar.');
  await yo.motor.enFila(async (d) => {
    const s = await cajon.leer();
    if (!s) throw new Error('Vuelve a entrar.');
    await abrir(s, antes);
    const llave = await crearLlave(nueva);
    await cajon.guardar(await sellar(d, llave));
    yo.llave = llave;
  });
  await quitarCara();
}

export async function activarCara() {
  const llave = actual?.llave;
  if (!llave) throw new Error('La demostración no usa Face ID ni huella.');
  const { secreto, credencial, sal } = await crearSecreto();
  const a = await envolver(llave, secreto, credencial, sal);
  // Si mientras tanto cambió la contraseña o se salió, no se guarda un acceso que no abre.
  if (actual?.llave !== llave) throw new Error('Vuelve a entrar.');
  await cajon.guardarAtajo(a);
}
export async function quitarCara() {
  await cajon.guardarAtajo(null);
  await borrarSecreto();
}

export async function borrarTodo() {
  // Sin esto el programa de Gmail seguiría mandando el último reporte. Si no hay internet, se borra igual.
  if (actual?.motor.yo().correo.length) await Promise.race([actual.motor.elegirCorreo([]).catch(() => {}), new Promise((si) => setTimeout(si, 8000))]);
  if (actual) cerrando = actual.motor.cerrar();
  await cerrando;
  if (!DEMO) { await cajon.borrar(); await borrarSecreto(); }
  // Al final: hasta aquí la pantalla abierta todavía lee los datos.
  actual = null;
}

/** La copia va cifrada con la misma contraseña de la app. */
export async function copia(): Promise<{ sellado: Sellado; hecha: string }> {
  if (!actual?.llave) throw new Error('La demostración no guarda copias.');
  const { motor: m, llave } = actual;
  let s: Sellado | null = null, hecha = '';
  await m.enFila(async (d) => { hecha = new Date().toISOString(); s = await sellar({ ...d, respaldado: hecha }, llave); });
  return { sellado: s!, hecha };
}

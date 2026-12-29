import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { fechaCorta, hoyEcuador, sumarDias } from '../nucleo/fechas';
import { nombreCara, puedeCara } from './cara';
import { compartir, esApk } from './navegador';
import { Aviso, Boton, Campo, Hoja, Opciones, Varias, Pantalla, Seccion, Texto } from './piezas';
import { hayGoogle } from './google';
import { DEMO, darPermiso, activarCara, borrarTodo, cambiarContrasena, copia, entrada, motor, quitarCara } from './telefono';
import type { Frecuencia } from '../../lector-avisos/src/reportes';
import { useTema } from './tema';

const CADA = [['semanal', 'Cada semana'], ['mensual', 'Cada mes'], ['trimestral', 'Cada trimestre'], ['anual', 'Cada año']] as const;
const DESDE = [['30', '1 mes'], ['90', '3 meses'], ['365', '1 año'], ['1095', '3 años']] as const;
const CERCA = ['correo', 'prueba', 'copia', 'cara', 'guardar'];
type Abierta = 'gmail' | 'historial' | 'contrasena' | 'borrar' | null;
function cuando(iso: string): string {
  const n = Date.parse(iso);
  return `${fechaCorta(hoyEcuador(n))}, ${new Date(n - 5 * 3600000).toISOString().slice(11, 16)}`;
}

export function MiCuenta({ onSalir, revisar, falla, traer, conectando }: { onSalir: () => void; revisar: () => Promise<void>; falla: string | null; traer: (() => void) | null; conectando: boolean }) {
  const c = useTema(), yo = motor().yo();
  const [nombre, ponNombre] = useState(yo.nombre), [cuentas, ponCuentas] = useState(yo.cuentasPropias.join(', '));
  const [hace, ponHace] = useState<(typeof DESDE)[number][0]>('90'), [abierta, abrir] = useState<Abierta>(conectando ? 'gmail' : null), [conPrograma, usarPrograma] = useState(!hayGoogle() || (yo.gmail.conectado && !yo.gmail.google)), [a, ponA] = useState(''), [b, ponB] = useState('');
  const [error, ponError] = useState<string | null>(null), [hecho, ponHecho] = useState<string | null>(null), [ocupado, ocupar] = useState<string | null>(null), [ultimo, recordar] = useState<string | null>(null);

  const [cada, ponCada] = useState<Frecuencia[]>(yo.correo), cambio = cada.length !== yo.correo.length || cada.some((x) => !yo.correo.includes(x));
  const [cara, ponCara] = useState<'no' | 'apagada' | 'activa'>('no');
  const mirarCara = async () => ponCara(DEMO || !(await puedeCara()) ? 'no' : (await entrada.conCara()) ? 'activa' : 'apagada');
  useEffect(() => { mirarCara().catch(() => {}); }, []);

  const hacer = async (que: string, f: () => Promise<string | void>) => {
    ocupar(que); recordar(que); ponError(null); ponHecho(null);
    try { const m = await f(); if (m) ponHecho(m); } catch (e) { ponError((e as Error).message); }
    ocupar(null);
  };
  const ver = (x: Abierta) => { ponError(null); ponHecho(null); ponA(''); ponB(''); abrir(x); };
  const mal = error ? <Aviso error>{error}</Aviso> : null;
  // La página es larga: el resultado se ve junto al botón que se tocó.
  const resultado = abierta ? null : error ? mal : hecho ? <Texto fuerte color={c.entra}>{hecho}</Texto> : null;
  return (
    <Pantalla cabecera={<>
      <Texto talla="titulo" fuerte color={c.sobreCampo} accessibilityRole="header">Mi cuenta</Texto>
      <Texto color={c.sobreCampo2}>Tus datos están solo en este teléfono, cifrados.</Texto>
    </>}>
      {ultimo && CERCA.includes(ultimo) ? null : resultado}
      <Seccion titulo="Avisos de mis bancos">
        <Texto suave>{!yo.gmail.conectado ? 'Tu Gmail todavía no está conectado.' : yo.gmail.revisado ? `${yo.gmail.google ? `Conectado a ${yo.gmail.google}. ` : ''}Última revisión: ${cuando(yo.gmail.revisado)}.` : 'Todavía no se revisa.'}</Texto>
        {yo.gmail.leidos !== null ? <Aviso>{`Trayendo tus movimientos: ${yo.gmail.leidos} hasta ahora. Deja la app abierta.`}</Aviso> : null}
        {falla ? <Aviso error>{falla}</Aviso> : null}
        {traer ? <Boton onPress={traer}>Traer movimientos nuevos</Boton> : yo.gmail.conectado ? <Boton segundo ocupado={ocupado === 'revisar'} onPress={() => hacer('revisar', revisar)}>Revisar ahora</Boton> : null}
        {yo.gmail.conectado && !DEMO && yo.gmail.leidos === null ? <Boton segundo onPress={() => { ponHace('365'); ver('historial'); }}>Traer más historial</Boton> : null}
        <Boton segundo onPress={() => ver('gmail')}>{yo.gmail.conectado ? 'Cambiar la conexión' : 'Conectar mi Gmail'}</Boton>
        {yo.sinLeer.length ? <View style={{ gap: 6 }}>
          <Texto fuerte>Correos que no supe leer</Texto>
          {yo.sinLeer.map((x, i) => <Texto key={i} talla="nota" suave>{x.asunto || 'Sin asunto'}, de {x.de}</Texto>)}
        </View> : null}
      </Seccion>
      <Seccion titulo="Para reconocer mis cuentas">
        <Campo rotulo="Nombre completo" value={nombre} onChangeText={ponNombre} ayuda="Como aparece en los avisos de tu banco." />
        <Campo rotulo="Mis cuentas" value={cuentas} onChangeText={ponCuentas} ayuda="Solo los últimos 4 números o más de cada una, separados por comas. Por ejemplo: 3303, 4444." />
        <Boton ocupado={ocupado === 'guardar'} onPress={() => hacer('guardar', async () => {
          await motor().cambiarYo(nombre, cuentas.split(/[,;\s]+/).filter(Boolean));
          return 'Guardado.';
        })}>Guardar</Boton>
        {ultimo === 'guardar' ? resultado : null}
      </Seccion>
      {yo.gmail.conectado && !yo.gmail.google && !DEMO ? <Seccion titulo="Reporte por correo">
        <Texto suave>Elige cada cuánto quieres recibirlo. Llega a tu mismo Gmail cuando termina cada período, con los datos hasta la última vez que abriste la app.</Texto>
        <Varias lista={CADA} valor={cada} onCambio={ponCada} />
        <Texto talla="nota" suave>Para armarlo, salen del teléfono tus totales y tus gastos con fecha, lugar y monto. Se guardan solo en tu cuenta de Google y se borran de ahí cuando el reporte llega a tu correo.</Texto>
        {yo.fallaCorreo ? <Aviso error>{yo.fallaCorreo}</Aviso> : null}
        {cambio ? <Boton ocupado={ocupado === 'correo'} onPress={() => hacer('correo', async () => { await motor().elegirCorreo(cada); return cada.length ? 'Reporte por correo activado.' : 'Reporte por correo apagado.'; })}>{cada.length ? 'Activar' : 'Apagar'}</Boton>
          : yo.correo.length ? <Boton segundo ocupado={ocupado === 'prueba'} onPress={() => hacer('prueba', async () => { await motor().probarCorreo(); return 'Prueba enviada. Revisa tu Gmail.'; })}>Enviarme una prueba</Boton> : null}
        {ultimo === 'correo' || ultimo === 'prueba' ? resultado : null}
      </Seccion> : null}
      <Seccion titulo="Copia de seguridad">
        <Texto suave>Si pierdes el teléfono o borras la app, la copia recupera tus datos y correcciones. Se abre con tu contraseña actual. Los gastos en efectivo que anotas no están en tu Gmail: solo se recuperan con una copia.</Texto>
        {yo.sinCopia ? <Texto fuerte>{yo.sinCopia === 1 ? 'Hay 1 gasto anotado que no está en tu última copia.' : `Hay ${yo.sinCopia} gastos anotados que no están en tu última copia.`}</Texto> : null}
        <Boton segundo ocupado={ocupado === 'copia'} onPress={() => hacer('copia', async () => {
          const { sellado, hecha } = await copia();
          if (!(await compartir(`mis-gastos-${hoyEcuador()}.json`, JSON.stringify(sellado)))) return;
          await motor().copiaHecha(hecha);
          return 'Copia lista.';
        })}>Guardar una copia</Boton>
        {ultimo === 'copia' ? resultado : null}
      </Seccion>
      <Seccion titulo="Seguridad">
        {cara === 'apagada' ? <>
          <Texto suave>{`Con ${nombreCara()} entras sin escribir la contraseña.${esApk() ? '' : ' Quien sepa el código de tu teléfono también podría entrar.'}`}</Texto>
          <Boton segundo ocupado={ocupado === 'cara'} onPress={() => hacer('cara', async () => { await activarCara(); await mirarCara(); return `Listo: ya puedes entrar con ${nombreCara()}. Guarda bien tu contraseña, la vas a necesitar para abrir tus copias.`; })}>{`Entrar con ${nombreCara()}`}</Boton>
        </> : cara === 'activa' ? <Boton segundo ocupado={ocupado === 'cara'} onPress={() => hacer('cara', async () => { await quitarCara(); await mirarCara(); return 'Ahora solo se entra con la contraseña.'; })}>{`Dejar de usar ${nombreCara()}`}</Boton> : null}
        {ultimo === 'cara' ? resultado : null}
        <Boton segundo onPress={() => ver('contrasena')}>Cambiar mi contraseña</Boton>
        <Boton segundo onPress={() => { entrada.salir(); onSalir(); }}>Salir</Boton>
        <Boton segundo onPress={() => ver('borrar')}>Borrar mis datos</Boton>
      </Seccion>

      <Hoja titulo="Conectar mi Gmail" abierta={abierta === 'gmail'} onCerrar={() => abrir(null)}>
        {!conPrograma ? <>
          <Texto>Elige tu cuenta de Google y acepta el permiso para leer tu correo. La app busca solo los avisos de tus bancos y los guarda en este teléfono.</Texto>
          <Texto talla="nota" suave>Google dirá que no verificó la app, porque es solo para la familia. Toca Configuración avanzada y luego Ir a Mis gastos.</Texto>
          {yo.gmail.conectado && !yo.gmail.google ? <Aviso>Ahora usas el programa de Gmail. Si cambias a este botón, dejarás de recibir el reporte por correo.</Aviso> : null}
        </> : <>
        <Texto>Pega los dos datos que te dio el programa de tu Gmail. La app recibe solo los avisos de tus bancos.</Texto>
        <Campo rotulo="Dirección" value={a} onChangeText={ponA} autoCapitalize="none" autoCorrect={false} placeholder="https://script.google.com/macros/s/…/exec" />
        <Campo rotulo="Clave" value={b} onChangeText={ponB} autoCapitalize="none" autoCorrect={false} secureTextEntry autoComplete="off" />
        </>}
        <View style={{ gap: 8 }}>
          <Texto talla="nota" fuerte>Traer movimientos desde hace</Texto>
          <Opciones lista={DESDE} valor={hace} onCambio={ponHace} />
          <Texto talla="nota" suave>{conPrograma ? '1 año puede tardar unos 15 minutos y 3 años cerca de una hora. Si se corta, sigue donde quedó.' : 'Mientras más tiempo elijas, más tarda. Si se corta, sigue donde quedó.'}</Texto>
        </View>
        {mal}
        <Boton ocupado={ocupado === 'conectar'} onPress={() => hacer('conectar', async () => {
          if (DEMO) throw new Error('La demostración no se conecta a Gmail.');
          const desde = sumarDias(hoyEcuador(), -Number(hace));
          if (!conPrograma) {
            if (!(await darPermiso(desde))) return;
            abrir(null);
            void revisar();
            return 'Gmail conectado.';
          }
          await motor().conectar({ direccion: a.trim(), clave: b.trim() }, desde);
          abrir(null);
          void revisar();
          return 'Gmail conectado.';
        })}>{conPrograma ? 'Conectar' : 'Conectar con Google'}</Boton>
        {hayGoogle() ? <Boton segundo onPress={() => { ponError(null); usarPrograma(!conPrograma); }}>{conPrograma ? 'Usar el botón de Google' : 'Ya tengo el programa de Gmail'}</Boton> : null}
        {yo.gmail.conectado && !DEMO ? <Boton segundo onPress={() => hacer('quitar', async () => { await motor().desconectar(); abrir(null); })}>Dejar de recoger mis avisos</Boton> : null}
      </Hoja>
      <Hoja titulo="Traer más historial" abierta={abierta === 'historial'} onCerrar={() => abrir(null)}>
        <Texto>{`${yo.gmail.desde ? `Ahora tienes movimientos desde el ${fechaCorta(yo.gmail.desde)}. ` : ''}Elige hasta dónde quieres ir. Lo que ya corregiste o anotaste se conserva.`}</Texto>
        <Opciones lista={DESDE.slice(1)} valor={hace} onCambio={ponHace} />
        <Texto talla="nota" suave>{yo.gmail.google ? 'Deja la app abierta mientras llegan. Si se corta, sigue donde quedó.' : '1 año puede tardar unos 15 minutos y 3 años cerca de una hora. Deja la app abierta y la pantalla encendida. Si se corta, sigue donde quedó.'}</Texto>
        {mal}
        <Boton ocupado={ocupado === 'historial'} onPress={() => hacer('historial', async () => {
          const desde = sumarDias(hoyEcuador(), -Number(hace));
          try { await motor().masAtras(desde); } catch (e) {
            if ((e as { codigo?: string }).codigo !== 'permiso') throw e;
            if (!(await darPermiso(desde))) return;
          }
          abrir(null);
          void revisar();
        })}>Traer</Boton>
      </Hoja>
      <Hoja titulo="Cambiar mi contraseña" abierta={abierta === 'contrasena'} onCerrar={() => abrir(null)}>
        <Campo rotulo="Contraseña actual" value={a} onChangeText={ponA} secureTextEntry autoComplete="current-password" />
        <Campo rotulo="Contraseña nueva" value={b} onChangeText={ponB} secureTextEntry autoComplete="new-password" ayuda="Al menos 8 caracteres. Las copias que ya hiciste se abren con la anterior." />
        {mal}
        <Boton ocupado={ocupado === 'contrasena'} onPress={() => hacer('contrasena', async () => { const activa = cara === 'activa'; await cambiarContrasena(a, b); abrir(null); await mirarCara(); return activa ? `Contraseña cambiada. Vuelve a activar ${nombreCara()} si quieres seguir usándolo.` : 'Contraseña cambiada.'; })}>Cambiar</Boton>
      </Hoja>
      <Hoja titulo="Borrar mis datos" abierta={abierta === 'borrar'} onCerrar={() => abrir(null)}>
        <Texto>Se borra todo lo que la app guarda en este teléfono, también los gastos en efectivo que anotaste. Los correos de tu Gmail no se tocan.</Texto>
        <Campo rotulo="Escribe BORRAR para confirmar" value={a} onChangeText={ponA} autoCapitalize="characters" autoCorrect={false} />
        {mal}
        <Boton ocupado={ocupado === 'borrar'} onPress={() => hacer('borrar', async () => {
          if (a.trim().toUpperCase() !== 'BORRAR') throw new Error('Escribe BORRAR para confirmar.');
          await borrarTodo();
          onSalir();
        })}>Borrar todo</Boton>
      </Hoja>
    </Pantalla>
  );
}

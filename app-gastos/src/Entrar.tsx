import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { nombreCara } from './cara';
import { elegirArchivo, esIphone, instalada } from './navegador';
import { Aviso, Boton, Campo, Pantalla, Texto } from './piezas';
import { DEMO, borrarTodo, entrada } from './telefono';
import { useTema } from './tema';

type Modo = 'entrar' | 'crear' | 'restaurar' | 'instalar' | 'olvido';

export function Entrar({ onEntrar, aviso }: { onEntrar: () => void; aviso: string | null }) {
  const c = useTema();
  const [modo, ponModo] = useState<Modo | null>(null), [ocupado, ocupar] = useState(false), [error, ponError] = useState<string | null>(null);
  const [clave, ponClave] = useState(DEMO ? 'demostracion' : ''), [otra, ponOtra] = useState(''), [nombre, ponNombre] = useState(''), [archivo, ponArchivo] = useState(''), [cara, ponCara] = useState(false);
  useEffect(() => {
    // En iPhone, Safari y la app de la pantalla de inicio guardan por separado: hay que empezar desde el ícono.
    if (!DEMO && esIphone() && !instalada()) { ponModo('instalar'); return; }
    entrada.hayDatos().then(async (hay) => { ponCara(hay && (await entrada.conCara().catch(() => false))); ponModo(hay ? 'entrar' : 'crear'); }, (e: Error) => { ponError(e.message); ponModo('crear'); });
  }, []);
  const hacer = async (f: () => Promise<void>) => {
    ocupar(true); ponError(null);
    try { await f(); onEntrar(); } catch (e) { ponError((e as Error).message); ocupar(false); }
  };
  const enviar = () => hacer(async () => {
    if (modo === 'entrar') return entrada.entrar(clave);
    if (modo === 'restaurar') return entrada.restaurar(archivo, clave);
    if (clave !== otra) throw new Error('Las dos contraseñas no son iguales.');
    return entrada.crear(nombre, clave);
  });
  return (
    <Pantalla cabecera={<View style={{ paddingTop: 48, paddingBottom: 16, gap: 8 }}>
      <Texto talla="cifra" fuerte color={c.sobreCampo}>Mis gastos</Texto>
      <Texto color={c.sobreCampo2}>Tus bancos, tarjetas y efectivo en un solo lugar.</Texto>
    </View>}>
      {aviso ? <Aviso error>{aviso}</Aviso> : null}
      {modo === 'instalar' ? <View style={{ gap: 14 }}>
        <Texto talla="sub" fuerte>Instálala en tu iPhone</Texto>
        <Texto>1. Abre esta página en Safari.</Texto>
        <Texto>2. Pulsa el botón Compartir.</Texto>
        <Texto>3. Elige Agregar a inicio y confirma.</Texto>
        <Texto>4. Cierra Safari y abre Mis gastos desde su ícono.</Texto>
      </View> : modo === 'olvido' ? <View style={{ gap: 18 }}>
        <Texto>Nadie puede recuperar tu contraseña. Puedes borrar lo guardado en este teléfono y empezar de nuevo: tus movimientos vuelven a leerse de Gmail, pero se pierden tus correcciones y los gastos en efectivo que anotaste, salvo que tengas una copia.</Texto>
        <Campo rotulo="Escribe BORRAR para confirmar" value={otra} onChangeText={ponOtra} autoCapitalize="characters" autoCorrect={false} />
        {error ? <Aviso error>{error}</Aviso> : null}
        <Boton onPress={async () => {
          if (otra.trim().toUpperCase() !== 'BORRAR') { ponError('Escribe BORRAR para confirmar.'); return; }
          try { await borrarTodo(); ponOtra(''); ponClave(''); ponError(null); ponModo('crear'); } catch (e) { ponError((e as Error).message); }
        }}>Borrar y empezar de nuevo</Boton>
        <Boton segundo onPress={() => { ponOtra(''); ponError(null); ponModo('entrar'); }}>Volver</Boton>
      </View> : modo ? <View style={{ gap: 18 }}>
        {modo === 'entrar' && cara ? <>
          <Boton ocupado={ocupado} onPress={() => hacer(entrada.entrarConCara)}>{`Entrar con ${nombreCara()}`}</Boton>
          <Texto suave style={{ textAlign: 'center' }}>o con tu contraseña</Texto>
        </> : null}
        {modo === 'crear' ? <Campo rotulo="Nombre completo" value={nombre} onChangeText={ponNombre} autoComplete="name" ayuda="Como aparece en los avisos de tu banco. Sirve para reconocer tus propias cuentas." /> : null}
        <Campo rotulo="Contraseña" value={clave} onChangeText={ponClave} secureTextEntry autoCapitalize="none" autoComplete={modo === 'crear' ? 'new-password' : 'current-password'} onSubmitEditing={modo === 'crear' ? undefined : enviar}
          ayuda={modo === 'crear' ? 'Al menos 8 caracteres. No uses la de tus bancos. Si la olvidas, nadie puede recuperarla.' : modo === 'restaurar' ? 'La que tenías cuando hiciste la copia.' : undefined} />
        {modo === 'crear' ? <Campo rotulo="Repite la contraseña" value={otra} onChangeText={ponOtra} secureTextEntry autoCapitalize="none" autoComplete="new-password" /> : null}
        {error ? <Aviso error>{error}</Aviso> : null}
        <Boton segundo={modo === 'entrar' && cara} onPress={enviar} ocupado={ocupado}>{modo === 'entrar' ? 'Entrar' : modo === 'crear' ? 'Empezar' : 'Recuperar mi copia'}</Boton>
        {modo === 'crear' ? <Boton segundo onPress={async () => { const t = await elegirArchivo(); if (t) { ponArchivo(t); ponError(null); ponModo('restaurar'); } }}>Tengo una copia</Boton> : null}
        {modo === 'entrar' && !DEMO ? <Boton segundo onPress={() => { ponError(null); ponModo('olvido'); }}>Olvidé mi contraseña</Boton> : null}
        {modo === 'restaurar' ? <Boton segundo onPress={() => { ponError(null); ponModo('crear'); }}>Volver</Boton> : null}
      </View> : null}
    </Pantalla>
  );
}

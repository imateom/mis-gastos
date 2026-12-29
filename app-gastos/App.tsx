import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Entrar } from './src/Entrar';
import { MiCuenta } from './src/MiCuenta';
import { Inicio, Movimientos, Reportes, type Filtro } from './src/Pantallas';
import { atrasDeVentana, capacitor, esApk, faltaAlto, pintarFondo } from './src/navegador';
import { Icono, Texto, s } from './src/piezas';
import { DEMO, darPermiso, entrada, motor, revisar as buscar } from './src/telefono';
import { useTema } from './src/tema';

const PARTES = [['inicio', 'Inicio', 'inicio'], ['movimientos', 'Movimientos', 'lista'], ['reportes', 'Reportes', 'barras'], ['cuenta', 'Mi cuenta', 'persona']] as const;
type Parte = (typeof PARTES)[number][0];

const CADA = 5 * 60000, BLOQUEO = 10 * 60000;

function Contenido() {
  const c = useTema(), m = useSafeAreaInsets();
  const [dentro, ponDentro] = useState(false), [parte, ponParte] = useState<Parte>('inicio'), [filtro, filtrar] = useState<Filtro>('todo'), [tarjeta, ponTarjeta] = useState<string | null>(null);
  // El botón Atrás de Android vuelve a Inicio antes de salir de la app.
  const ir = (x: Parte, f: Filtro = 'todo', deTarjeta: string | null = null, conGmail = false) => {
    conectar(conGmail);
    ponFallaGoogle(null);
    if (!DEMO && parte === 'inicio' && x !== 'inicio') history.pushState(null, '');
    if (!DEMO && parte !== 'inicio' && x === 'inicio') history.back();
    filtrar(f);
    ponTarjeta(deTarjeta);
    ponParte(x);
  };
  useEffect(() => {
    if (DEMO) return;
    const atras = () => { if (!atrasDeVentana()) ponParte('inicio'); };
    // La franja del reloj es vino en claro y en oscuro: los íconos van claros.
    if (esApk()) void capacitor()!.nativePromise('SystemBars', 'setStyle', { bar: 'StatusBar', style: 'DARK' }).catch(() => {});
    addEventListener('popstate', atras);
    return () => removeEventListener('popstate', atras);
  }, []);
  const [, refrescar] = useState(0), [falla, ponFalla] = useState<string | null>(null), [pide, ponPide] = useState(false), [conectando, conectar] = useState(false), [listo, ponListo] = useState(DEMO), [fallaGoogle, ponFallaGoogle] = useState<string | null>(null), ultima = useRef(0);

  const revisar = useCallback(async () => {
    ultima.current = Date.now();
    const m = motor();
    try { await buscar(); void m.actualizarCorreo(); ultima.current = Date.now(); ponFalla(null); ponPide(false); if (m.yo().gmail.conectado) ponFallaGoogle(null); } catch (e) {
      // Que Google pida el permiso otra vez no es una falla: basta un botón. Se espera a que la persona lo toque.
      const permiso = (e as { codigo?: string }).codigo === 'permiso' && m.yo().gmail.conectado;
      if (!permiso) ultima.current = 0;
      ponPide(permiso);
      ponFalla(permiso && !(e as { explica?: boolean }).explica ? null : (e as Error).message);
    }
  }, []);
  const salir = () => { ponDentro(false); ponParte('inicio'); ponFalla(null); ponPide(false); };
  const traer = async () => {
    ponFallaGoogle(null);
    try { if (await darPermiso(null)) await revisar(); } catch (e) { ponFalla((e as Error).message); }
  };
  useEffect(() => {
    if (DEMO) return;
    void entrada.volver().catch(() => ({ dentro: false, falla: null })).then((v) => { ponFallaGoogle(v.falla); if (v.dentro) ponDentro(true); ponListo(true); });
  }, []);

  useEffect(() => {
    if (!dentro) return;
    const dejar = motor().escuchar(() => refrescar((n) => n + 1));
    void revisar();
    let oculta = 0;
    const cambia = () => {
      if (document.hidden) { oculta = Date.now(); return; }
      // Tras un rato sin usarla se vuelve a pedir la contraseña; si fue poco, solo se buscan avisos nuevos.
      if (!DEMO && oculta && Date.now() - oculta > BLOQUEO) { entrada.salir(); salir(); return; }
      if (Date.now() - ultima.current > CADA) void revisar();
      refrescar((n) => n + 1);
    };
    document.addEventListener('visibilitychange', cambia);
    return () => { dejar(); document.removeEventListener('visibilitychange', cambia); };
  }, [dentro, revisar]);

  useWindowDimensions(); // si cambia el alto, se vuelve a medir la barra de abajo
  useEffect(() => { pintarFondo(dentro ? c.zona : c.fondo); }, [dentro, c]);

  // Si la carga avanza, el corte anterior ya pasó.
  const cargando = dentro && motor().yo().gmail.leidos !== null;
  return (
    <View style={{ flex: 1, backgroundColor: c.fondo }}>
      <StatusBar style="light" />
      {!listo ? null : !dentro ? <Entrar aviso={fallaGoogle} onEntrar={() => { ponFallaGoogle(null); ponDentro(true); }} /> : <>
        {parte === 'inicio' ? <Inicio ir={ir} conectado={motor().yo().gmail.conectado} falla={cargando ? null : falla ?? fallaGoogle} traer={pide ? traer : null} /> : parte === 'movimientos' ? <Movimientos filtroInicial={filtro} tarjetaInicial={tarjeta} /> : parte === 'reportes' ? <Reportes /> : <MiCuenta onSalir={salir} revisar={revisar} falla={cargando ? null : falla ?? fallaGoogle} traer={pide ? traer : null} conectando={conectando} />}
        <View style={{ borderTopWidth: 1, borderColor: c.linea, backgroundColor: c.zona, paddingBottom: faltaAlto() ? 0 : m.bottom }}>
          <View accessibilityRole="tablist" style={[s.columna, { flexDirection: 'row', paddingHorizontal: 4 }]}>
            {PARTES.map(([id, nombre, icono]) => {
              const viva = id === parte, color = viva ? c.marca : c.tinta2;
              return (
                <Pressable key={id} accessibilityRole="tab" accessibilityLabel={nombre} accessibilityState={{ selected: viva }} onPress={() => ir(id)} style={{ flexGrow: 1, flexBasis: 0, minWidth: 'min-content' as unknown as number, alignItems: 'center', paddingVertical: 8, gap: 2 }}>
                  <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: viva ? c.viva : undefined }}><Icono n={icono} color={color} /></View><Texto fuerte={viva} color={color} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontSize: 13, lineHeight: 18 }}>{nombre}</Texto>
                </Pressable>
              );
            })}
          </View>
        </View>
      </>}
      {DEMO ? <View style={{ backgroundColor: c.aviso, paddingVertical: 6, paddingHorizontal: 12 }}><Texto talla="nota" color={c.sobreAviso} style={{ textAlign: 'center' }}>Demostración con datos inventados</Texto></View> : null}
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><Contenido /></SafeAreaProvider>;
}

import { useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text as T, TextInput, View, type TextInputProps, type ScrollViewInstance, type TextProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { rubro, type Rubro } from '../nucleo/rubro';
import type { Vista } from '../nucleo/tipos';
import { alAbrirVentana, faltaAlto, pintarFondo } from './navegador';
import { LETRA, dinero, useTema } from './tema';

export const ANCHO = 560;
const LADO = 16;

const TRAZOS = {
  inicio: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  barras: 'M5 20v-7M12 20V4M19 20v-11',
  persona: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  izquierda: 'M15 5l-7 7 7 7',
  derecha: 'M9 5l7 7-7 7',
  cambio: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  mas: 'M12 5v14M5 12h14',
  alerta: 'M12 7v6M12 17h.01M12 21a9 9 0 100-18 9 9 0 000 18z',
  buscar: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4 4',
  hoja: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3',
  cafe: 'M5 9h11v5a4 4 0 01-4 4H9a4 4 0 01-4-4zM16 10h2a2 2 0 010 5h-2M8 3v3M12 3v3',
  super: 'M4 5h2l2 10h9l2-7H7M9 19h.01M16 19h.01',
  comida: 'M7 3v7M4 3v5a3 3 0 006 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10',
  transporte: 'M5 5h14v11H5zM5 11h14M8 19v-3M16 19v-3',
  pan: 'M4 12a5 5 0 015-5h6a5 5 0 010 10H9a5 5 0 01-5-5zM9 9l2 3M13 9l2 3',
  auto: 'M5 20V5a1 1 0 011-1h7a1 1 0 011 1v15M4 20h11M5 10h9M14 12h2a1 1 0 011 1v3a1.500 1.500 0 003 0V9l-3-3',
  salud: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  ropa: 'M8 4l-5 4 2 4 2-1v9h10v-9l2 1 2-4-5-4a4 4 0 01-8 0z',
  servicio: 'M13 3L5 14h6l-1 7 8-11h-6z',
  ocio: 'M4 6h16v12H4zM10 9l5 3-5 3z',
  estudio: 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  compra: 'M5 8h14l-1 12H6zM9 8a3 3 0 016 0',
  cajero: 'M3 7h18v10H3zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5',
  tarjeta: 'M3 6h18v12H3zM3 10h18M7 15h3',
  entrada: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  cerrar: 'M6 6l12 12M18 6L6 18',
};
export type NombreIcono = keyof typeof TRAZOS;
export function Icono({ n, color, t = 24 }: { n: NombreIcono; color: string; t?: number }) {
  return (
    <Svg width={t} height={t} viewBox="0 0 24 24" fill="none">
      <Path d={TRAZOS[n]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const TALLAS = { cifra: 44, titulo: 28, sub: 20, texto: 16, nota: 14 };
export function Texto({ talla = 'texto', fuerte, suave, color, style, ...p }: TextProps & { talla?: keyof typeof TALLAS; fuerte?: boolean; suave?: boolean; color?: string }) {
  const c = useTema(), n = TALLAS[talla];
  return (
    <T maxFontSizeMultiplier={talla === 'cifra' ? 1.2 : 1.6} {...p}
      style={[{ fontFamily: LETRA, fontSize: n, lineHeight: Math.round(n * (n > 24 ? 1.15 : 1.4)), color: color ?? (suave ? c.tinta2 : c.tinta), fontWeight: fuerte ? (n > 24 ? '800' : '700') : '400', fontVariant: ['tabular-nums'] }, talla === 'cifra' && { letterSpacing: -1 }, style]} />
  );
}

export function Boton({ children, onPress, segundo, ocupado, icono, style }: { children: string; onPress: () => void; segundo?: boolean; ocupado?: boolean; icono?: NombreIcono; style?: ViewStyle }) {
  const c = useTema();
  return (
    <Pressable accessibilityRole="button" disabled={ocupado} onPress={onPress}
      style={({ pressed }) => [s.boton, { backgroundColor: segundo ? c.zona : c.marca, opacity: pressed || ocupado ? 0.7 : 1 }, style]}>
      {icono && !ocupado ? <Icono n={icono} t={20} color={segundo ? c.tinta : c.sobreMarca} /> : null}
      {ocupado ? <ActivityIndicator color={segundo ? c.tinta : c.sobreMarca} /> : <Texto fuerte color={segundo ? c.tinta : c.sobreMarca} style={{ flexShrink: 1, textAlign: 'center' }}>{children}</Texto>}
    </Pressable>
  );
}

export function Campo({ rotulo, ayuda, ...p }: TextInputProps & { rotulo: string; ayuda?: string }) {
  const c = useTema();
  return (
    <View style={{ gap: 6 }}>
      <Texto talla="nota" fuerte>{rotulo}</Texto>
      <TextInput accessibilityLabel={rotulo} placeholderTextColor={c.tinta2} {...p} style={[s.campo, { borderColor: c.linea, color: c.tinta, backgroundColor: c.zona }, p.style]} />
      {ayuda ? <Texto talla="nota" suave>{ayuda}</Texto> : null}
    </View>
  );
}

/** Con `desliza` van en una sola fila que se mueve con el dedo, y la elegida siempre queda a la vista. */
export function Opciones<V extends string>({ lista, valor, onCambio, desliza }: { lista: readonly (readonly [V, string])[]; valor: V; onCambio: (v: V) => void; desliza?: boolean }) {
  const c = useTema(), fila = useRef<ScrollViewInstance>(null), ancho = useRef(0), lugar = useRef<Partial<Record<V, { x: number; width: number }>>>({});
  const mostrar = (v: V) => {
    const l = lugar.current[v];
    if (l && ancho.current) fila.current?.scrollTo({ x: l.x + l.width + LADO <= ancho.current ? 0 : l.x - 60, animated: false });
  };
  const botones = lista.map(([v, n]) => (
    <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === valor }} onPress={() => { onCambio(v); if (desliza) mostrar(v); }}
      onLayout={desliza ? (e) => { lugar.current[v] = e.nativeEvent.layout; if (v === valor) mostrar(v); } : undefined}
      style={[s.opcion, { backgroundColor: v === valor ? c.marca : c.zona }]}>
      <Texto talla="nota" fuerte color={v === valor ? c.sobreMarca : c.tinta}>{n}</Texto>
    </Pressable>
  ));
  if (!desliza) return <View accessibilityRole="tablist" style={s.opciones}>{botones}</View>;
  return <ScrollView ref={fila} onLayout={(e) => { ancho.current = e.nativeEvent.layout.width; mostrar(valor); }} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={s.borde} contentContainerStyle={{ gap: 8, paddingHorizontal: LADO }}>{botones}</ScrollView>;
}

/** Como `Opciones`, pero se pueden elegir varias. */
export function Varias<V extends string>({ lista, valor, onCambio }: { lista: readonly (readonly [V, string])[]; valor: V[]; onCambio: (v: V[]) => void }) {
  const c = useTema();
  return (
    <View style={s.opciones}>
      {lista.map(([v, n]) => {
        const si = valor.includes(v);
        return (
          <Pressable key={v} accessibilityRole="checkbox" accessibilityLabel={n} accessibilityState={{ checked: si }} aria-checked={si} onPress={() => onCambio(lista.map(([x]) => x).filter((x) => (x === v ? !si : valor.includes(x))))}
            style={[s.opcion, { backgroundColor: si ? c.marca : c.zona }]}>
            <Texto talla="nota" fuerte color={si ? c.sobreMarca : c.tinta}>{si ? `✓ ${n}` : n}</Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Aviso({ children, error, onPress }: { children: string; error?: boolean; onPress?: () => void }) {
  const c = useTema();
  return (
    <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : 'alert'} onPress={onPress} style={[s.aviso, { backgroundColor: error ? c.zona : c.aviso }]}>
      <Texto talla="nota" fuerte color={error ? c.error : c.sobreAviso} style={{ flex: 1 }}>{children}</Texto>
      {onPress ? <Icono n="derecha" t={18} color={c.sobreAviso} /> : null}
    </Pressable>
  );
}

export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <View style={{ gap: 12 }}><Texto talla="sub" fuerte accessibilityRole="header">{titulo}</Texto>{children}</View>;
}

/** Bloque que agrupa lo que va junto. */
export function Caja({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useTema();
  return <View style={[{ backgroundColor: c.zona, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 14 }, style]}>{children}</View>;
}

/** Pantalla con cabecera de color a todo el ancho. */
export function Pantalla({ cabecera, children }: { cabecera: ReactNode; children: ReactNode }) {
  const c = useTema(), m = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fondo }} contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
      <View style={{ backgroundColor: c.campo, paddingTop: m.top + 18, paddingBottom: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}><View style={s.columna}>{cabecera}</View></View>
      <View style={[s.columna, { paddingTop: 16, gap: 24 }]}>{children}</View>
    </ScrollView>
  );
}

export function Hoja({ titulo, abierta, onCerrar, children }: { titulo: string; abierta: boolean; onCerrar: () => void; children: ReactNode }) {
  const c = useTema(), m = useSafeAreaInsets();
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => (abierta ? pintarFondo(c.fondo) : undefined), [abierta, c]);
  useEffect(() => (abierta ? alAbrirVentana(() => cerrar.current()) : undefined), [abierta]);
  return (
    <Modal visible={abierta} transparent animationType="slide" onRequestClose={onCerrar}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onCerrar} style={[StyleSheet.absoluteFill, { backgroundColor: '#0008' }]} />
        <View style={[s.hoja, { backgroundColor: c.fondo, paddingBottom: (faltaAlto() ? 0 : m.bottom) + 20 }]}>
          <View style={s.fila}>
            <Texto talla="sub" fuerte numberOfLines={2} style={{ flex: 1 }}>{titulo}</Texto>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onCerrar} style={s.toque}><Icono n="cerrar" color={c.tinta} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 16 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const SIGNO: Record<Vista['flujo'], string> = { salida: '', entrada: '+', interno: '', anulado: '', revisar: '' };
const NOTA: Partial<Record<Vista['flujo'], string>> = { interno: 'No es gasto', anulado: 'Anulado', revisar: 'Por revisar' };
/** Fondo y trazo de cada tipo de gasto; en modo oscuro se invierten. */
const TONO: Record<Rubro, [string, string]> = {
  cafe: ['#ffc59b', '#4a2712'], pan: ['#f6d68c', '#443410'], comida: ['#ffb3b0', '#4c1820'], super: ['#aee0c0', '#173b27'], auto: ['#ffd0a8', '#4b2a10'], transporte: ['#b7d0ff', '#1b2f55'],
  salud: ['#a9e6e0', '#103d3b'], ropa: ['#f1b8ec', '#4a1a48'], servicio: ['#ffe28a', '#453500'], ocio: ['#d9c4ff', '#352454'], estudio: ['#c5dca0', '#2b3a12'], compra: ['#d9c4ff', '#352454'],
  cajero: ['#bfe5e8', '#163c40'], persona: ['#ccd0f5', '#282c57'], propio: ['#f7bcd5', '#4a1530'], tarjeta: ['#f7bcd5', '#4a1530'], entrada: ['#aee0c0', '#173b27'],
};
const DIBUJO: Partial<Record<Rubro, NombreIcono>> = { propio: 'cambio' };
export function Chapa({ de }: { de: Rubro }) {
  const c = useTema(), [claro, oscuro] = TONO[de];
  return <View aria-hidden style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.oscuro ? oscuro : claro }}><Icono n={DIBUJO[de] ?? (de as NombreIcono)} t={22} color={c.oscuro ? claro : oscuro} /></View>;
}

export function Movimiento({ m, onPress }: { m: Vista; onPress: () => void }) {
  const c = useTema(), nota = NOTA[m.flujo] ?? (m.anotado ? (m.anotado < m.centavos ? `Sin anotar ${dinero(m.centavos - m.anotado)}` : 'Ya anotado') : undefined);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.mov, { opacity: pressed ? 0.6 : 1 }]}>
      <Chapa de={rubro(m)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto fuerte numberOfLines={1}>{m.titulo}</Texto>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {m.ruta ? <Texto talla="nota" fuerte numberOfLines={1} color={c.marca} style={{ flexShrink: 1 }}>{m.ruta.corta}</Texto> : null}
          <Texto talla="nota" suave numberOfLines={1} style={{ flexShrink: m.ruta ? 0 : 1 }}>{[m.ruta ? null : m.medio, m.hora?.slice(0, 5) ?? (m.ruta ? null : m.detalle)].filter(Boolean).join(', ')}</Texto>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Texto fuerte={!nota} suave={!!nota} color={m.flujo === 'entrada' ? c.entra : undefined} style={m.flujo === 'anulado' && { textDecorationLine: 'line-through' }}>
          {SIGNO[m.flujo] + dinero(m.centavos)}
        </Texto>
        {nota ? <Texto talla="nota" suave={m.flujo !== 'revisar'} fuerte={m.flujo === 'revisar'} color={m.flujo === 'revisar' ? c.marca : undefined}>{nota}</Texto> : null}
      </View>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  columna: { width: '100%', maxWidth: ANCHO, alignSelf: 'center', paddingHorizontal: LADO },
  /** Para lo que se desliza: llega hasta el borde de la pantalla. */
  borde: { marginHorizontal: -LADO, flexGrow: 0 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toque: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  boton: { flexDirection: 'row', gap: 8, minHeight: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  campo: { minHeight: 50, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, fontSize: 16, fontFamily: LETRA },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opcion: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, justifyContent: 'center' },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14 },
  hoja: { width: '100%', maxWidth: ANCHO, alignSelf: 'center', maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 12 },
  mov: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, minHeight: 60 },
});

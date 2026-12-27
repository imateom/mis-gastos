import type { ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text as T, TextInput, View, type TextInputProps, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { Vista } from '../nucleo/tipos';
import { dinero, useTema } from './tema';

export const ANCHO = 560;

const TRAZOS = {
  inicio: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  barras: 'M5 20v-7M12 20V4M19 20v-11',
  persona: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  izquierda: 'M15 5l-7 7 7 7',
  derecha: 'M9 5l7 7-7 7',
  cambio: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  cerrar: 'M6 6l12 12M18 6L6 18',
};
export function Icono({ n, color, t = 24 }: { n: keyof typeof TRAZOS; color: string; t?: number }) {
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
      style={[{ fontSize: n, lineHeight: Math.round(n * (n > 24 ? 1.15 : 1.4)), color: color ?? (suave ? c.tinta2 : c.tinta), fontWeight: fuerte ? '700' : '400', fontVariant: ['tabular-nums'] }, talla === 'cifra' && { letterSpacing: -1 }, style]} />
  );
}

export function Boton({ children, onPress, segundo, ocupado }: { children: string; onPress: () => void; segundo?: boolean; ocupado?: boolean }) {
  const c = useTema();
  return (
    <Pressable accessibilityRole="button" disabled={ocupado} onPress={onPress}
      style={({ pressed }) => [s.boton, { backgroundColor: segundo ? c.zona : c.marca, opacity: pressed || ocupado ? 0.7 : 1 }]}>
      {ocupado ? <ActivityIndicator color={segundo ? c.tinta : c.sobreMarca} /> : <Texto fuerte color={segundo ? c.tinta : c.sobreMarca}>{children}</Texto>}
    </Pressable>
  );
}

export function Campo({ rotulo, ayuda, ...p }: TextInputProps & { rotulo: string; ayuda?: string }) {
  const c = useTema();
  return (
    <View style={{ gap: 6 }}>
      <Texto talla="nota" fuerte>{rotulo}</Texto>
      <TextInput accessibilityLabel={rotulo} placeholderTextColor={c.tinta2} {...p} style={[s.campo, { borderColor: c.linea, color: c.tinta, backgroundColor: c.fondo }, p.style]} />
      {ayuda ? <Texto talla="nota" suave>{ayuda}</Texto> : null}
    </View>
  );
}

export function Opciones<V extends string>({ lista, valor, onCambio }: { lista: readonly (readonly [V, string])[]; valor: V; onCambio: (v: V) => void }) {
  const c = useTema();
  return (
    <View accessibilityRole="tablist" style={s.opciones}>
      {lista.map(([v, n]) => (
        <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === valor }} onPress={() => onCambio(v)}
          style={[s.opcion, { backgroundColor: v === valor ? c.marca : c.zona }]}>
          <Texto talla="nota" fuerte color={v === valor ? c.sobreMarca : c.tinta}>{n}</Texto>
        </Pressable>
      ))}
    </View>
  );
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

/** Pantalla con cabecera de color a todo el ancho. */
export function Pantalla({ cabecera, children }: { cabecera: ReactNode; children: ReactNode }) {
  const c = useTema(), m = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fondo }} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
      <View style={{ backgroundColor: c.campo, paddingTop: m.top + 20, paddingBottom: 24 }}><View style={s.columna}>{cabecera}</View></View>
      <View style={[s.columna, { paddingTop: 24, gap: 32 }]}>{children}</View>
    </ScrollView>
  );
}

export function Hoja({ titulo, abierta, onCerrar, children }: { titulo: string; abierta: boolean; onCerrar: () => void; children: ReactNode }) {
  const c = useTema(), m = useSafeAreaInsets();
  return (
    <Modal visible={abierta} transparent animationType="slide" onRequestClose={onCerrar}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onCerrar} style={[StyleSheet.absoluteFill, { backgroundColor: '#0008' }]} />
        <View style={[s.hoja, { backgroundColor: c.fondo, paddingBottom: m.bottom + 20 }]}>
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
export function Movimiento({ m, onPress }: { m: Vista; onPress: () => void }) {
  const c = useTema(), nota = NOTA[m.flujo] ?? (m.anotado ? (m.anotado < m.centavos ? `Sin anotar ${dinero(m.centavos - m.anotado)}` : 'Ya anotado') : undefined);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.mov, { borderColor: c.linea, opacity: pressed ? 0.6 : 1 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto fuerte numberOfLines={1}>{m.titulo}</Texto>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {m.flujo === 'interno' ? <Icono n="cambio" t={16} color={c.marca} /> : null}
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
  columna: { width: '100%', maxWidth: ANCHO, alignSelf: 'center', paddingHorizontal: 20 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toque: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  boton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  campo: { minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16 },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opcion: { minHeight: 44, borderRadius: 22, paddingHorizontal: 11, justifyContent: 'center' },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, padding: 14 },
  hoja: { width: '100%', maxWidth: ANCHO, alignSelf: 'center', maxHeight: '88%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12 },
  mov: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth },
});

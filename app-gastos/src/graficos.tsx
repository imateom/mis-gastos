import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';
import { MESES, diaSemana, fechaCorta, nombreDia, partes, type Periodo } from '../nucleo/fechas';
import { acumulado, breve, niveles } from '../nucleo/mapa';
import type { Barra, Suma } from '../nucleo/tipos';
import { Caja, Texto, s } from './piezas';
import { dinero, mayuscula, useTema } from './tema';

const ALTO = 140;

/** Gasto por día o por mes. Al tocar una barra se ve su valor. */
export function Barras({ barras, hoy }: { barras: Barra[]; hoy: string }) {
  const c = useTema(), [elegida, elegir] = useState<string | null>(null);
  const max = Math.max(...barras.map((b) => b.centavos), 1);
  const mensual = barras.some((b) => b.desde !== b.hasta);
  const viva = barras.find((b) => b.desde === elegida) ?? barras.find((b) => hoy >= b.desde && hoy <= b.hasta) ?? barras.reduce((a, b) => (b.centavos > a.centavos ? b : a));
  const nombre = (b: Barra) => { const [a, m] = partes(b.desde); return mensual ? mayuscula(`${MESES[m - 1]} ${a}`) : fechaCorta(b.desde); };
  const corto = (b: Barra) => { const [, m, d] = partes(b.desde); return mensual ? MESES[m - 1].slice(0, barras.length > 6 ? 1 : 3) : String(d); };
  const cada = mensual ? Math.ceil(barras.length / 12) : Math.ceil(barras.length / 7);
  return (
    <View>
      <View style={[s.fila, { justifyContent: 'space-between', marginBottom: 12 }]}>
        <Texto talla="nota" suave>{nombre(viva)}</Texto><Texto fuerte>{dinero(viva.centavos)}</Texto>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: ALTO, borderBottomWidth: 1, borderColor: c.linea }}>
        {barras.map((b) => (
          <Pressable key={b.desde} accessibilityRole="button" accessibilityLabel={`${nombre(b)}: ${dinero(b.centavos)}`} onPress={() => elegir(b.desde)}
            style={{ flex: 1, height: ALTO, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 1 }}>
            <View style={{ width: '100%', maxWidth: 36, height: b.centavos ? Math.max(2, (b.centavos / max) * (ALTO - 4)) : 0, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: b === viva ? c.barraViva : c.barra }} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 6 }} aria-hidden>
        {barras.map((b, i) => (
          <View key={b.desde} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
            {i % cada === 0 ? <Texto talla="nota" suave style={{ width: 34, flexShrink: 0, textAlign: 'center' }}>{corto(b)}</Texto> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Lista de mayor a menor, con una barra que compara el tamaño. */
export function Sumas({ lista, limite = 6, deTarjeta }: { lista: Suma[]; limite?: number; deTarjeta?: boolean }) {
  const c = useTema(), [todo, ver] = useState(false), unidad = deTarjeta ? 'consumo' : 'gasto';
  const max = lista[0]?.centavos ?? 1;
  return (
    <View style={{ gap: 14 }}>
      {(todo ? lista : lista.slice(0, limite)).map((x) => (
        <View key={x.nombre} style={{ gap: 6 }}>
          <View style={s.fila}>
            <Texto numberOfLines={1} style={{ flex: 1 }}>{x.nombre}</Texto>
            <Texto talla="nota" suave>{x.veces} {unidad}{x.veces === 1 ? '' : 's'}</Texto>
            <Texto fuerte>{dinero(x.centavos)}</Texto>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.linea }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: deTarjeta ? colorDe(x.nombre) ?? c.barraViva : c.barraViva, width: `${Math.max(1, (x.centavos / max) * 100)}%` }} />
          </View>
        </View>
      ))}
      {lista.length > limite ? (
        <Pressable accessibilityRole="button" onPress={() => ver(!todo)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Texto fuerte color={c.marca}>{todo ? 'Ver menos' : `Ver los ${lista.length}`}</Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Resumen({ filas }: { filas: [string, number, string?][] }) {
  const c = useTema();
  return (
    <View style={{ backgroundColor: c.zona, borderRadius: 22, paddingHorizontal: 16 }}>
      {filas.map(([n, v, nota], i) => (
        <View key={n} style={[s.fila, { paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: c.linea }]}>
          <View style={{ flex: 1 }}><Texto>{n}</Texto>{nota ? <Texto talla="nota" suave>{nota}</Texto> : null}</View>
          <Texto fuerte>{dinero(v)}</Texto>
        </View>
      ))}
    </View>
  );
}

const ANTES: Record<Periodo, string> = { dia: 'el día anterior', semana: 'la semana anterior', mes: 'el mes anterior', trimestre: 'el trimestre anterior', anio: 'el año anterior', rango: 'los días previos' };
export function compara(ahora: number, antes: number | null, p: Periodo, enCurso: boolean): string {
  const tramo = enCurso ? `${ANTES[p]} a la misma fecha` : ANTES[p];
  if (antes === null) return `Todavía no hay datos completos de ${ANTES[p]}`.replace('de el ', 'del ');
  if (!antes) return `Sin gastos en ${tramo}`;
  const d = ahora - antes;
  return d === 0 ? `Igual que ${tramo}` : `${dinero(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que ${tramo}`;
}

/** Un color por entidad. Con letra blanca se leen en claro y en oscuro. */
const COLOR: [string, string][] = [['Diners', '#1f5fae'], ['Titanium', '#59616d'], ['JEP', '#1b7a4b'], ['Pichincha', '#8a5a00'], ['Jardín Azuayo', '#0f6f7c']];
export const colorDe = (nombre: string) => COLOR.find(([n]) => nombre.startsWith(n))?.[1];

/** Las tarjetas del mes, en una fila que se desliza. */
export function Tarjetas({ lista, onPress }: { lista: Suma[]; onPress: (nombre: string) => void }) {
  const c = useTema();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.borde} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
      {lista.map((x) => {
        const [, banco, resto] = x.nombre.match(/^(.*?)\s*(·\d+|débito)?$/)!, veces = `${x.veces} consumo${x.veces === 1 ? '' : 's'}`;
        return (
          <Pressable key={x.nombre} accessibilityRole="button" accessibilityLabel={`${x.nombre}: ${dinero(x.centavos)}, ${veces}`} onPress={() => onPress(x.nombre)}
            style={({ pressed }) => ({ minWidth: 148, minHeight: 98, borderRadius: 18, padding: 14, gap: 14, justifyContent: 'space-between', backgroundColor: colorDe(x.nombre) ?? c.campo, opacity: pressed ? 0.8 : 1 })}>
            <View style={[s.fila, { justifyContent: 'space-between' }]}><Texto talla="nota" fuerte color="#ffffff">{banco}</Texto><Texto talla="nota" color="#ffffff">{resto}</Texto></View>
            <View><Texto talla="sub" fuerte color="#ffffff">{dinero(x.centavos)}</Texto><Texto talla="nota" color="#ffffff">{veces}</Texto></View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Cómo va creciendo el gasto del mes, contra el mes anterior. Va sobre el color de la cabecera. */
export function Curva({ barras, antes, hoy }: { barras: Barra[]; antes: Barra[] | null; hoy: string }) {
  const c = useTema(), [ancho, medir] = useState(0), alto = 88, margen = 7;
  const a = acumulado(barras, hoy), b = antes ? acumulado(antes, '9') : [];
  const max = Math.max(...a, ...b, 1), dias = Math.max(barras.length, b.length);
  const punto = (v: number, i: number): [number, number] => [margen + (i * (ancho - 2 * margen)) / (dias - 1), margen + (1 - v / max) * (alto - margen)];
  const linea = (l: number[]) => l.map((v, i) => punto(v, i).map((x) => x.toFixed(1)).join(',')).join(' ');
  const [x, y] = punto(a.at(-1) ?? 0, Math.max(0, a.length - 1)), mes = (l: Barra[]) => mayuscula(MESES[partes(l[0].desde)[1] - 1]);
  return (
    <View style={{ marginTop: 14 }}>
      <View onLayout={(e) => medir(e.nativeEvent.layout.width)} style={{ height: alto + 1 }} accessibilityRole="image"
        accessibilityLabel={`${mes(barras)} va en ${dinero(a.at(-1) ?? 0)}${antes ? `. ${mes(antes)} cerró en ${dinero(b.at(-1) ?? 0)}` : ''}`}>
        {ancho ? (
          <Svg width={ancho} height={alto + 1}>
            <Polygon points={`${margen},${alto} ${linea(a)} ${x},${alto}`} fill="#ffffff" fillOpacity={0.14} />
            {b.length ? <Polyline points={linea(b)} fill="none" stroke={c.sobreCampo2} strokeWidth={2} strokeDasharray="3 5" strokeLinecap="round" /> : null}
            <Polyline points={linea(a)} fill="none" stroke="#ffffff" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={x} cy={y} r={5.5} fill="#ffffff" stroke={c.campo} strokeWidth={2.5} />
          </Svg>
        ) : null}
      </View>
      <View style={[s.fila, { gap: 16, marginTop: 4 }]} aria-hidden>
        <Texto talla="nota" color={c.sobreCampo2} style={{ flex: 1 }}>Día 1 al {barras.length}</Texto>
        <Marca color="#ffffff">{mes(barras)}</Marca>
        {antes ? <Marca color={c.sobreCampo2} cortada>{mes(antes)}</Marca> : null}
      </View>
    </View>
  );
}
function Marca({ children, color, cortada }: { children: string; color: string; cortada?: boolean }) {
  return (
    <View style={[s.fila, { gap: 6 }]}>
      <Svg width={18} height={4}><Line x1={2} y1={2} x2={16} y2={2} stroke={color} strokeWidth={cortada ? 2 : 3} strokeDasharray={cortada ? '3 5' : undefined} strokeLinecap="round" /></Svg>
      <Texto talla="nota" color={color}>{children}</Texto>
    </View>
  );
}

/** El mes como calendario: mientras más gasto, más fuerte el color. */
export function MapaDelMes({ barras, hoy, dia, onDia }: { barras: Barra[]; hoy: string; dia: string; onDia: (d: string) => void }) {
  const c = useTema(), n = niveles(barras), vacios = (diaSemana(barras[0].desde) + 6) % 7, ancho = '14.2857%' as const;
  return (
    <Caja style={{ paddingHorizontal: 10, gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => <View key={x} aria-hidden style={{ width: ancho, alignItems: 'center', paddingBottom: 4 }}><Texto talla="nota" suave>{x}</Texto></View>)}
        {Array.from({ length: vacios }, (_, i) => <View key={`v${i}`} style={{ width: ancho }} />)}
        {barras.map((b, i) => {
          const futuro = b.desde > hoy, color = futuro ? c.tinta2 : c.sobreEscala[n[i]], monto = breve(b.centavos);
          return (
            <Pressable key={b.desde} disabled={futuro} accessibilityRole="button" accessibilityLabel={`${nombreDia(b.desde)}: ${dinero(b.centavos)}`} accessibilityState={{ selected: b.desde === dia }} onPress={() => onDia(b.desde)}
              style={{ width: ancho, height: 52, padding: 1, borderRadius: 14, borderWidth: 2, borderColor: b.desde === dia ? c.tinta : 'transparent' }}>
              <View style={{ flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: futuro ? undefined : c.escala[n[i]], opacity: futuro ? 0.6 : 1 }}>
                <Texto talla="nota" color={color} maxFontSizeMultiplier={1} style={{ fontSize: 13, lineHeight: 16 }}>{i + 1}</Texto>
                {monto ? <Texto talla="nota" fuerte color={color} maxFontSizeMultiplier={1} style={{ lineHeight: 17 }}>{monto}</Texto> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={[s.fila, { gap: 6, justifyContent: 'center' }]} aria-hidden>
        <Texto talla="nota" suave>Menos</Texto>
        {c.escala.slice(1).map((x) => <View key={x} style={{ width: 22, height: 10, borderRadius: 5, backgroundColor: x }} />)}
        <Texto talla="nota" suave>Más gasto</Texto>
      </View>
    </Caja>
  );
}

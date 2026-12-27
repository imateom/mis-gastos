import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MESES, fechaCorta, partes, type Periodo } from '../nucleo/fechas';
import type { Barra, Suma } from '../nucleo/tipos';
import { Texto, s } from './piezas';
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
export function Sumas({ lista, limite = 6, unidad = 'gasto' }: { lista: Suma[]; limite?: number; unidad?: 'gasto' | 'consumo' }) {
  const c = useTema(), [todo, ver] = useState(false);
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
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.zona }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.barraViva, width: `${Math.max(1, (x.centavos / max) * 100)}%` }} />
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
    <View style={{ backgroundColor: c.zona, borderRadius: 16, paddingHorizontal: 16 }}>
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

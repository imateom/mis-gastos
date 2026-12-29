import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { MESES, diaSemana, fechaCorta, partes, sumarDias, tramo, vecino, type Tramo } from '../nucleo/fechas';
import { Boton, Hoja, Icono, Texto, s } from './piezas';
import { mayuscula, useTema } from './tema';

/** Un mes con sus días para tocar. Los días futuros no se pueden elegir. */
export function Mes({ ver, ponVer, hoy, desde, hasta, onToca }: { ver: Tramo; ponVer: (t: Tramo) => void; hoy: string; desde: string; hasta: string | null; onToca: (d: string) => void }) {
  const c = useTema(), [anio, mes] = partes(ver.desde), vacios = (diaSemana(ver.desde) + 6) % 7, total = partes(ver.hasta)[2];
  return (
    <View style={{ gap: 16 }}>
      <View style={s.fila}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" style={s.toque} onPress={() => ponVer(vecino('mes', ver, -1))}><Icono n="izquierda" color={c.tinta} /></Pressable>
        <Texto fuerte style={{ flex: 1, textAlign: 'center' }}>{mayuscula(MESES[mes - 1])} {anio}</Texto>
        <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" style={s.toque} onPress={() => ponVer(vecino('mes', ver, 1))}><Icono n="derecha" color={c.tinta} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => <View key={x} style={{ width: '14.28%', alignItems: 'center' }}><Texto talla="nota" suave>{x}</Texto></View>)}
        {Array.from({ length: vacios }, (_, i) => <View key={`v${i}`} style={{ width: '14.28%' }} />)}
        {Array.from({ length: total }, (_, i) => {
          const d = sumarDias(ver.desde, i), punta = d === desde || d === hasta, dentro = !!hasta && d > desde && d < hasta, futuro = d > hoy;
          return (
            <Pressable key={d} disabled={futuro} accessibilityRole="button" accessibilityLabel={fechaCorta(d)} accessibilityState={{ selected: punta || dentro }} onPress={() => onToca(d)}
              style={{ width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center', opacity: futuro ? 0.35 : 1, backgroundColor: punta ? c.marca : dentro ? c.viva : undefined, borderRadius: punta ? 10 : 0 }}>
              <Texto fuerte={punta} color={punta ? c.sobreMarca : c.tinta}>{i + 1}</Texto>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Elegir un rango: primer toque, desde; segundo toque, hasta. */
export function Calendario({ abierto, valor, hoy, onElegir, onCerrar }: { abierto: boolean; valor: Tramo; hoy: string; onElegir: (t: Tramo) => void; onCerrar: () => void }) {
  const [desde, ponDesde] = useState(valor.desde), [hasta, ponHasta] = useState<string | null>(valor.hasta), [ver, ponVer] = useState(tramo('mes', valor.hasta));
  useEffect(() => { if (abierto) { ponDesde(valor.desde); ponHasta(valor.hasta); ponVer(tramo('mes', valor.hasta)); } }, [abierto]);
  const toca = (d: string) => {
    if (hasta || d < desde) { ponDesde(d); ponHasta(null); } else ponHasta(d);
  };
  return (
    <Hoja titulo="Elige las fechas" abierta={abierto} onCerrar={onCerrar}>
      <Texto suave>{hasta ? `${fechaCorta(desde)} al ${fechaCorta(hasta)}` : `Desde el ${fechaCorta(desde)}. Toca el último día.`}</Texto>
      <Mes ver={ver} ponVer={ponVer} hoy={hoy} desde={desde} hasta={hasta} onToca={toca} />
      <Boton onPress={() => onElegir({ desde, hasta: hasta ?? desde })}>Ver reporte</Boton>
    </Hoja>
  );
}

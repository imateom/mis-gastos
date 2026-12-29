import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { diasEntre, hoyEcuador, nombreDia, nombreTramo, sumarDias, tramo, vecino, type Periodo, type Tramo } from '../nucleo/fechas';
import { libroDeMovimientos, libroDeReporte, type Libro } from '../nucleo/excel';
import type { Vista } from '../nucleo/tipos';
import { Anotar } from './Anotar';
import { Calendario } from './Calendario';
import { Exportar } from './Exportar';
import { Dudosas } from './Dudosas';
import { Detalle } from './Detalle';
import { Barras, Resumen, Sumas, compara } from './graficos';
import { motor } from './telefono';
import { Aviso, Boton, Campo, Icono, Movimiento, Opciones, Pantalla, Seccion, Texto, s } from './piezas';
import { dinero, mayuscula, useTema } from './tema';

const enCurso = (t: Tramo, hoy: string) => hoy >= t.desde && hoy < t.hasta;

export type Filtro = 'todo' | 'gasto' | 'tarjeta' | 'cajero' | 'interno' | 'entrada' | 'revisar';
export interface Ir { (a: 'movimientos' | 'cuenta', filtro?: Filtro): void }

export function Inicio({ ir, conectado, falla }: { ir: Ir; conectado: boolean; falla: string | null }) {
  const c = useTema(), hoy = hoyEcuador(), mes = tramo('mes', hoy);
  const r = motor().reporte('mes', mes, hoy), l = motor().movimientos(mes);
  const [abierto, abrir] = useState<Vista | null>(null);
  const { gmail: { leidos }, sinCopia } = motor().yo(), [anotando, anotar] = useState(false), dudosas = motor().dudosas(), [viendo, ver] = useState(false);
  const gastoHoy = l.filter((m) => m.fecha === hoy).reduce((a, m) => a + m.gastoCentavos, 0);
  return (
    <Pantalla cabecera={<>
      <Texto color={c.sobreCampo2}>Gastaste en {nombreTramo('mes', mes)}</Texto>
      <Texto talla="cifra" fuerte color={c.sobreCampo} adjustsFontSizeToFit numberOfLines={1}>{dinero(r.gasto)}</Texto>
      <Texto talla="nota" color={c.sobreCampo2}>{compara(r.gasto, r.gastoAnterior, 'mes', enCurso(mes, hoy))}</Texto>
      <View style={[s.fila, { marginTop: 20, justifyContent: 'space-between' }]}>
        <Texto color={c.sobreCampo}>Hoy, {nombreDia(hoy)}</Texto><Texto talla="sub" fuerte color={c.sobreCampo}>{dinero(gastoHoy)}</Texto>
      </View>
    </>}>
        <Boton onPress={() => anotar(true)}>Anotar gasto en efectivo</Boton>
        {leidos !== null ? <Aviso>{`Trayendo tus movimientos: ${leidos} hasta ahora. Deja la app abierta.`}</Aviso> : null}
        {falla ? <Aviso error>{falla}</Aviso> : null}
        {conectado ? null : <Aviso onPress={() => ir('cuenta')}>Conecta tu Gmail para que lleguen tus movimientos.</Aviso>}
        {r.porRevisar ? <Aviso onPress={() => ir('movimientos', 'revisar')}>{r.porRevisar === 1 ? 'Hay 1 movimiento que no sé si es gasto. Tócalo para decirme.' : `Hay ${r.porRevisar} movimientos que no sé si son gasto. Tócalos para decirme.`}</Aviso> : null}
        {dudosas.length ? <Aviso onPress={() => ver(true)}>{dudosas.length === 1 ? 'Hay 1 movimiento marcado como gasto que parece ser entre tus cuentas. Tócalo para revisarlo.' : `Hay ${dudosas.length} movimientos marcados como gasto que parecen ser entre tus cuentas. Tócalo para revisarlos.`}</Aviso> : null}
        {sinCopia >= 10 ? <Aviso onPress={() => ir('cuenta')}>{`Tienes ${sinCopia} gastos anotados sin copia de seguridad. Tócalo para guardarla.`}</Aviso> : null}
        <Seccion titulo="Día a día"><Barras barras={r.barras} hoy={hoy} /></Seccion>
        <Seccion titulo="Consumos de mis tarjetas">
          {r.porTarjeta.length ? <Sumas lista={r.porTarjeta} unidad="consumo" /> : <Texto suave>Aún no hay consumos este mes.</Texto>}
        </Seccion>
        <Seccion titulo="No cuenta como gasto">
          <Resumen filas={[['Entre mis cuentas', r.entreCuentas], ['Pagos de mis tarjetas', r.pagosTarjeta, 'Las compras ya se contaron'], ['Dinero que recibí', r.entradas]]} />
        </Seccion>
        <Seccion titulo="Lo último">
          <View>{l.slice(0, 5).map((m) => <Movimiento key={m.id} m={m} onPress={() => abrir(m)} />)}</View>
          {l.length ? (
            <Pressable accessibilityRole="button" onPress={() => ir('movimientos')} style={{ minHeight: 44, justifyContent: 'center' }}><Texto fuerte color={c.marca}>Ver todos</Texto></Pressable>
          ) : <Texto suave>Tus movimientos aparecerán aquí cuando lleguen los avisos de tus bancos o anotes un gasto.</Texto>}
        </Seccion>
      <Anotar abierta={anotando} onCerrar={() => anotar(false)} />
      <Dudosas abierta={viendo} lista={dudosas} onCerrar={() => ver(false)} />
      <Detalle m={abierto} onCerrar={() => abrir(null)} />
    </Pantalla>
  );
}

function Navega({ p, t, hoy, onCambio }: { p: Periodo; t: Tramo; hoy: string; onCambio: (t: Tramo) => void }) {
  const c = useTema(), sig = vecino(p, t, 1), fin = sig.desde > hoy;
  return (
    <View style={[s.fila, { marginHorizontal: -10, gap: 0 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Anterior" style={s.toque} onPress={() => onCambio(vecino(p, t, -1))}><Icono n="izquierda" color={c.sobreCampo} /></Pressable>
      <Texto fuerte color={c.sobreCampo} style={{ flex: 1, textAlign: 'center' }}>{mayuscula(nombreTramo(p, t))}</Texto>
      <Pressable accessibilityRole="button" accessibilityLabel="Siguiente" accessibilityState={{ disabled: fin }} disabled={fin} style={[s.toque, { opacity: fin ? 0.3 : 1 }]} onPress={() => onCambio(sig)}><Icono n="derecha" color={c.sobreCampo} /></Pressable>
    </View>
  );
}

const FILTROS = [['todo', 'Todo'], ['gasto', 'Gastos'], ['tarjeta', 'Tarjetas'], ['cajero', 'Cajero'], ['interno', 'Entre mis cuentas'], ['entrada', 'Recibido'], ['revisar', 'Por revisar']] as const;
const PASA: Record<Filtro, (m: Vista) => boolean> = {
  todo: () => true, gasto: (m) => m.flujo === 'salida', tarjeta: (m) => m.tipo === 'compra', cajero: (m) => m.tipo === 'retiro', interno: (m) => m.flujo === 'interno',
  entrada: (m) => m.flujo === 'entrada', revisar: (m) => m.flujo === 'revisar',
};
const plano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function Movimientos({ filtroInicial }: { filtroInicial: Filtro }) {
  const c = useTema(), hoy = hoyEcuador();
  const [t, ponT] = useState(tramo('mes', hoy)), [filtro, filtrar] = useState<Filtro>(filtroInicial), [buscado, buscar] = useState(''), [anotando, anotar] = useState(false), [libro, exportar] = useState<Libro | null>(null);
  const [abierto, abrir] = useState<Vista | null>(null);
  const visibles = motor().movimientos(t).filter((m) => PASA[filtro](m) && plano(`${m.titulo} ${m.detalle ?? ''} ${m.medio} ${m.ruta ? `${m.ruta.corta} ${m.ruta.de} ${m.ruta.a}` : ''}`).includes(plano(buscado.trim())));
  const dias = new Map<string, Vista[]>();
  for (const m of visibles) dias.set(m.fecha, [...(dias.get(m.fecha) ?? []), m]);
  return (
    <Pantalla cabecera={<>
      <Texto talla="titulo" fuerte color={c.sobreCampo} accessibilityRole="header" style={{ marginBottom: 8 }}>Movimientos</Texto>
      <Navega p="mes" t={t} hoy={hoy} onCambio={ponT} />
    </>}>
      <View style={{ gap: 16 }}>
        <Boton segundo onPress={() => anotar(true)}>Anotar gasto en efectivo</Boton>
        <Campo rotulo="Buscar" value={buscado} onChangeText={buscar} placeholder="Comercio, cuenta o detalle" autoCorrect={false} />
        <Opciones lista={FILTROS} valor={filtro} onCambio={filtrar} />
        {visibles.length ? <Pressable accessibilityRole="button" onPress={() => exportar(libroDeMovimientos(t, visibles))} style={{ minHeight: 44, justifyContent: 'center' }}><Texto fuerte color={c.marca}>Pasar esta lista a Excel</Texto></Pressable> : null}
      </View>
      {!visibles.length ? <Texto suave>No hay movimientos con estos filtros.</Texto> : null}
      <View style={{ gap: 24 }}>
        {[...dias].map(([d, ms]) => (
          <View key={d}>
            <View style={s.fila}>
              <Texto fuerte style={{ flex: 1 }}>{mayuscula(nombreDia(d))}</Texto>
              <Texto talla="nota" suave>Gasto {dinero(ms.reduce((a, m) => a + m.gastoCentavos, 0))}</Texto>
            </View>
            {ms.map((m) => <Movimiento key={m.id} m={m} onPress={() => abrir(m)} />)}
          </View>
        ))}
      </View>
      <Anotar abierta={anotando} onCerrar={() => anotar(false)} />
      <Exportar libro={libro} onCerrar={() => exportar(null)} />
      <Detalle m={abierto} onCerrar={() => abrir(null)} />
    </Pantalla>
  );
}

const PERIODOS = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['trimestre', 'Trimestre'], ['anio', 'Año'], ['rango', 'Fechas']] as const;

export function Reportes() {
  const c = useTema(), hoy = hoyEcuador();
  const [p, ponP] = useState<Periodo>('mes'), [t, ponT] = useState<Tramo>(tramo('mes', hoy));
  const [rango, ponRango] = useState<Tramo>({ desde: sumarDias(hoy, -13), hasta: hoy }), [calendario, verCalendario] = useState(false), [libro, exportar] = useState<Libro | null>(null);
  const [abierto, abrir] = useState<Vista | null>(null);
  const cambia = (x: Periodo) => {
    if (x === 'rango') { ponT(rango); verCalendario(true); } else ponT(tramo(x, t.hasta < hoy ? t.hasta : hoy));
    ponP(x);
  };
  const r = motor().reporte(p, t, hoy), l = p === 'dia' ? motor().movimientos(t) : [];
  const dias = Math.min(diasEntre(t), hoy >= t.desde && hoy <= t.hasta ? diasEntre({ desde: t.desde, hasta: hoy }) : Infinity);
  return (
    <Pantalla cabecera={<>
      <Texto talla="titulo" fuerte color={c.sobreCampo} accessibilityRole="header" style={{ marginBottom: 8 }}>Reportes</Texto>
      <Navega p={p} t={t} hoy={hoy} onCambio={ponT} />
      <Texto talla="cifra" fuerte color={c.sobreCampo} adjustsFontSizeToFit numberOfLines={1} style={{ textAlign: 'center' }}>{dinero(r.gasto)}</Texto>
      <Texto talla="nota" color={c.sobreCampo2} style={{ textAlign: 'center' }}>{compara(r.gasto, r.gastoAnterior, p, enCurso(t, hoy))}</Texto>
    </>}>
      <View style={{ gap: 12 }}>
        <Opciones lista={PERIODOS} valor={p} onCambio={cambia} />
        {p === 'rango' ? <Pressable accessibilityRole="button" onPress={() => verCalendario(true)} style={{ minHeight: 44, justifyContent: 'center' }}><Texto fuerte color={c.marca}>Cambiar las fechas</Texto></Pressable> : null}
      </View>
        <Resumen filas={[
          ...(dias > 1 ? [['Promedio por día', Math.round(r.gasto / dias)] as [string, number]] : []),
          ['Consumos con tarjeta', r.tarjetas, 'Incluidos en el gasto'],
          ...(r.efectivo ? [['Gastos en efectivo', r.efectivo, 'Los que anotaste, incluidos en el gasto'] as [string, number, string]] : []),
          ['Entre mis cuentas', r.entreCuentas, 'No es gasto'],
          ['Pagos de mis tarjetas', r.pagosTarjeta, 'No es gasto'],
          ['Dinero que recibí', r.entradas],
        ]} />
        {r.porRevisar ? <Texto suave>{r.porRevisar === 1 ? 'Falta revisar 1 movimiento, que todavía no suma.' : `Falta revisar ${r.porRevisar} movimientos, que todavía no suman.`}</Texto> : null}
        {r.barras.length ? <Seccion titulo={r.barras.some((b) => b.desde !== b.hasta) ? 'Gasto por mes' : 'Gasto por día'}><Barras barras={r.barras} hoy={hoy} /></Seccion> : null}
        {r.porComercio.length ? <Seccion titulo="En qué se fue"><Sumas lista={r.porComercio} /></Seccion> : null}
        {r.porTarjeta.length ? <Seccion titulo="Por tarjeta"><Sumas lista={r.porTarjeta} unidad="consumo" /></Seccion> : null}
        <Boton segundo onPress={() => exportar(libroDeReporte(p, t, r, motor().movimientos(t)))}>Pasar este reporte a Excel</Boton>
        {p === 'dia' && l.length ? <Seccion titulo="Movimientos del día"><View>{l.map((m) => <Movimiento key={m.id} m={m} onPress={() => abrir(m)} />)}</View></Seccion> : null}
      <Exportar libro={libro} onCerrar={() => exportar(null)} />
      <Calendario abierto={calendario} valor={rango} hoy={hoy} onCerrar={() => verCalendario(false)} onElegir={(x) => { ponRango(x); ponT(x); verCalendario(false); }} />
      <Detalle m={abierto} onCerrar={() => abrir(null)} />
    </Pantalla>
  );
}

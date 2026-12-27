import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { centavosDe } from '../nucleo/efectivo';
import { fechaCorta, hoyEcuador, sumarDias, tramo } from '../nucleo/fechas';
import type { Vista } from '../nucleo/tipos';
import { Mes } from './Calendario';
import { Aviso, Boton, Campo, Hoja, Opciones, Texto } from './piezas';
import { motor } from './telefono';
import { dinero } from './tema';

const DIAS = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['otro', 'Otro día']] as const;
type Dia = (typeof DIAS)[number][0];

/** Anota un gasto en efectivo. Con `m` cambia o borra uno ya anotado. */
export function Anotar({ abierta, m, onCerrar }: { abierta: boolean; m?: Vista; onCerrar: () => void }) {
  const hoy = hoyEcuador();
  const [monto, ponMonto] = useState(''), [que, ponQue] = useState(''), [fecha, ponFecha] = useState(hoy), [dia, ponDia] = useState<Dia>('hoy');
  const [ver, ponVer] = useState(tramo('mes', hoy)), [error, ponError] = useState<string | null>(null), [seguro, asegurar] = useState(false), [ocupado, ocupar] = useState(false);
  useEffect(() => {
    if (!abierta) return;
    const f = m?.fecha ?? hoy;
    ponMonto(m ? dinero(m.centavos).slice(1) : ''); ponQue(m?.titulo ?? ''); ponFecha(f); ponVer(tramo('mes', f));
    ponDia(f === hoy ? 'hoy' : f === sumarDias(hoy, -1) ? 'ayer' : 'otro'); ponError(null); asegurar(false);
  }, [abierta, m]);
  const elige = (d: Dia) => { ponDia(d); if (d !== 'otro') ponFecha(d === 'hoy' ? hoy : sumarDias(hoy, -1)); };
  const hacer = async (f: () => Promise<void>) => {
    ocupar(true); ponError(null);
    try { await f(); onCerrar(); } catch (e) { ponError((e as Error).message); }
    ocupar(false);
  };
  return (
    <Hoja titulo={m ? 'Gasto en efectivo' : 'Anotar gasto en efectivo'} abierta={abierta} onCerrar={onCerrar}>
      <Campo rotulo="¿Cuánto?" value={monto} onChangeText={ponMonto} inputMode="decimal" placeholder="1,50" autoComplete="off" />
      <Campo rotulo="¿En qué?" value={que} onChangeText={ponQue} placeholder="Pan" maxLength={60} autoComplete="off" />
      <View style={{ gap: 8 }}>
        <Texto talla="nota" fuerte>¿Cuándo?</Texto>
        <Opciones lista={DIAS} valor={dia} onCambio={elige} />
        {dia === 'otro' ? <><Texto suave>{fechaCorta(fecha)}</Texto><Mes ver={ver} ponVer={ponVer} hoy={hoy} desde={fecha} hasta={null} onToca={ponFecha} /></> : null}
      </View>
      {error ? <Aviso error>{error}</Aviso> : null}
      <Boton ocupado={ocupado} onPress={() => hacer(() => motor().anotar({ centavos: centavosDe(monto), que, fecha }, hoy, m?.id))}>Guardar</Boton>
      {m ? <Boton segundo onPress={() => (seguro ? hacer(() => motor().borrarAnotado(m.id)) : asegurar(true))}>{seguro ? 'Toca otra vez para borrarlo' : 'Borrar'}</Boton> : null}
      <Texto talla="nota" suave>Si sacaste ese dinero de un cajero en los últimos 31 días, se descuenta de ese retiro y no se cuenta dos veces.</Texto>
    </Hoja>
  );
}

import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { nombreDia } from '../nucleo/fechas';
import type { Correccion, Vista } from '../nucleo/tipos';
import { Anotar } from './Anotar';
import { Aviso, Boton, Hoja, Opciones, Texto, s } from './piezas';
import { motor } from './telefono';
import { dinero, mayuscula } from './tema';

const ES = [['salida', 'Gasto'], ['interno', 'Entre mis cuentas'], ['entrada', 'Dinero que recibí']] as const;

export function Detalle({ m, onCerrar }: { m: Vista | null; onCerrar: () => void }) {
  const [error, ponError] = useState<string | null>(null);
  const [ultimo, recordar] = useState(m);
  useEffect(() => { if (m) { recordar(m); ponError(null); } }, [m]);
  const v = m ?? ultimo;
  const corrige = async (flujo: Correccion | null) => {
    try {
      await motor().corregir(v!.id, flujo);
      onCerrar();
    } catch (e) { ponError((e as Error).message); }
  };
  const fila = (a: string, b: string | null) => b ? <View key={a} style={s.fila}><Texto suave style={{ flex: 1 }}>{a}</Texto><Texto style={{ flexShrink: 1, textAlign: 'right' }}>{b}</Texto></View> : null;
  if (v?.tipo === 'efectivo') return <Anotar abierta={!!m} m={v} onCerrar={onCerrar} />;
  return (
    <Hoja titulo={v?.titulo ?? ''} abierta={!!m} onCerrar={onCerrar}>
      {v ? <>
        <Texto talla="titulo" fuerte>{dinero(v.centavos)}</Texto>
        {v.flujo === 'anulado' ? <Texto suave>Este movimiento se anuló y no suma.</Texto> : (
          <View style={{ gap: 10 }}>
            <Texto fuerte>{v.flujo === 'revisar' ? '¿Qué fue este movimiento?' : 'Cuenta como'}</Texto>
            <Opciones lista={ES} valor={v.flujo as Correccion} onCambio={corrige} />
            {v.corregido ? <Boton segundo onPress={() => corrige(null)}>Quitar mi corrección</Boton> : null}
          </View>
        )}
        {error ? <Aviso error>{error}</Aviso> : null}
        <View style={{ gap: 8 }}>
          {fila('Nombre', v.titulo.length > 40 ? v.titulo : null)}
          {fila('Fecha', mayuscula(nombreDia(v.fecha)) + (v.hora ? `, ${v.hora.slice(0, 5)}` : ''))}
          {v.ruta ? [fila('De', v.ruta.de), fila('A', v.ruta.a), fila('A nombre de', v.ruta.aNombreDe)] : fila('Cuenta o tarjeta', v.medio)}
          {fila('Detalle', v.detalle)}
          {fila('Costo de la operación', v.costoCentavos ? dinero(v.costoCentavos) : null)}
          {v.anotado ? fila('Ya anotado en efectivo', dinero(v.anotado)) : null}
          {v.anotado ? fila('Cuenta como gasto', dinero(v.gastoCentavos)) : null}
          {fila('Avisos del banco', v.avisos > 1 ? `${v.avisos}, contados una sola vez` : null)}
        </View>
        {v.tipo === 'retiro' && v.flujo === 'salida' ? <Texto talla="nota" suave>Los gastos en efectivo que anotes después de este retiro se descuentan de aquí, para no contarlos dos veces.</Texto> : null}
      </> : null}
    </Hoja>
  );
}

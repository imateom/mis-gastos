import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { fechaCorta } from '../nucleo/fechas';
import type { Vista } from '../nucleo/tipos';
import { Aviso, Boton, Hoja, Texto, s } from './piezas';
import { motor } from './telefono';
import { dinero, useTema } from './tema';

/** Movimientos que la persona marcó como gasto y que ahora parecen internos. Ella decide; la app no los cambia sola. */
export function Dudosas({ abierta, lista, onCerrar }: { abierta: boolean; lista: Vista[]; onCerrar: () => void }) {
  const c = useTema(), [error, ponError] = useState<string | null>(null);
  // Al resolverlas la lista queda vacía: se sigue mostrando la última mientras la hoja se cierra.
  const [ultima, recordar] = useState(lista);
  useEffect(() => { if (lista.length) recordar(lista); }, [lista]);
  useEffect(() => { if (abierta) ponError(null); }, [abierta]);
  const l = lista.length ? lista : ultima;
  const resolver = async (internas: boolean) => {
    try { await motor().resolverDudosas(l.map((m) => m.id), internas); onCerrar(); } catch (e) { ponError((e as Error).message); }
  };
  return (
    <Hoja titulo="¿Son entre tus cuentas?" abierta={abierta} onCerrar={onCerrar}>
      <Texto>Están marcados como gasto, pero por los nombres y las cuentas parecen dinero que moviste entre lo tuyo o pagos de tus tarjetas.</Texto>
      <Boton onPress={() => resolver(true)}>No son gasto, corregir</Boton>
      <Boton segundo onPress={() => resolver(false)}>Sí son gasto, dejar así</Boton>
      <Texto talla="nota" suave>Si solo algunos son gasto, ciérralo y cámbialos uno por uno en Movimientos.</Texto>
      {error ? <Aviso error>{error}</Aviso> : null}
      <View>
        {l.map((m) => (
          <View key={m.id} style={[s.mov, { borderColor: c.linea, borderBottomWidth: 1 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto fuerte numberOfLines={1}>{m.titulo}</Texto>
              <Texto talla="nota" suave numberOfLines={1}>{fechaCorta(m.fecha)}, {m.medio}</Texto>
            </View>
            <Texto fuerte>{dinero(m.centavos)}</Texto>
          </View>
        ))}
      </View>
    </Hoja>
  );
}

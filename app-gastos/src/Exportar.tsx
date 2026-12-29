import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { hacerExcel, type Celda, type Libro } from '../nucleo/excel';
import { compartir } from './navegador';
import { Aviso, Boton, Hoja, Opciones, Texto } from './piezas';
import { dinero, useTema } from './tema';

const TOPE = 60;
const muestra = (x: Celda) => (x.v === null ? '' : x.t === 'dinero' ? dinero(Number(x.v)) : x.t === 'fecha' ? String(x.v).split('-').reverse().join('/') : String(x.v));

/** Vista previa del Excel y botón para compartirlo. */
export function Exportar({ libro, onCerrar }: { libro: Libro | null; onCerrar: () => void }) {
  const c = useTema();
  const [ultimo, recordar] = useState(libro), [n, elegir] = useState('0'), [error, ponError] = useState<string | null>(null), [ocupado, ocupar] = useState(false);
  useEffect(() => { if (libro) { recordar(libro); elegir('0'); ponError(null); } }, [libro]);
  const l = libro ?? ultimo, h = l?.hojas[Number(n)] ?? l?.hojas[0];
  const enviar = async () => {
    ocupar(true); ponError(null);
    try { if (await compartir(l!.archivo, await hacerExcel(l!), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')) onCerrar(); } catch (e) { ponError((e as Error).message); }
    ocupar(false);
  };
  const total = h?.filas.at(-1)?.[0]?.v === 'Total', visibles = !h || h.filas.length <= TOPE ? h?.filas ?? [] : [...h.filas.slice(0, TOPE), ...(total ? [h.filas.at(-1)!] : [])];
  return (
    <Hoja titulo="Vista previa del Excel" abierta={!!libro} onCerrar={onCerrar}>
      {l && h ? <>
        <Boton ocupado={ocupado} onPress={enviar}>Compartir Excel</Boton>
        {error ? <Aviso error>{error}</Aviso> : null}
        <Texto talla="nota" suave>Elige correo, WhatsApp o guardarlo. El archivo no lleva contraseña: envíalo solo a quien quieras que vea tus gastos.</Texto>
        {l.hojas.length > 1 ? <Opciones lista={l.hojas.map((x, i) => [String(i), x.nombre] as const)} valor={n} onCambio={elegir} /> : null}
        <ScrollView horizontal style={{ borderWidth: 1, borderColor: c.linea, borderRadius: 12, backgroundColor: c.zona }}>
          <View>
            {visibles.map((f, i) => (
              <View key={i} style={{ flexDirection: 'row', minHeight: 30, borderTopWidth: i ? 1 : 0, borderColor: c.linea, backgroundColor: f[0]?.t === 'cabecera' ? c.campo : undefined }}>
                {h.anchos.map((w, j) => {
                  const x = f[j] ?? { v: null }, derecha = x.t === 'dinero' || x.t === 'numero';
                  return <Texto key={j} talla="nota" numberOfLines={1} fuerte={x.fuerte || x.t === 'cabecera' || x.t === 'titulo'} color={x.t === 'cabecera' ? c.sobreCampo : undefined} style={{ width: Math.max(w * 7.2, 64), paddingHorizontal: 7, paddingVertical: 5, textAlign: derecha ? 'right' : 'left' }}>{muestra(x)}</Texto>;
                })}
              </View>
            ))}
          </View>
        </ScrollView>
        {h.filas.length > visibles.length ? <Texto talla="nota" suave>{`Aquí ves las primeras ${TOPE - 1} filas. El archivo trae las ${h.filas.length - 1 - (total ? 1 : 0)}.`}</Texto> : null}
      </> : null}
    </Hoja>
  );
}

import { mayusculaInicial, nombreDia, nombreTramo, type Periodo, type Tramo } from './fechas.ts';
import type { Flujo, Reporte, Vista } from './tipos.ts';

/** El libro es el mismo para la vista previa y para el archivo: lo que se ve es lo que se comparte. */
export type Celda = { v: string | number | null; t?: 'dinero' | 'fecha' | 'numero' | 'titulo' | 'cabecera'; fuerte?: boolean; formula?: string };
export interface HojaExcel { nombre: string; anchos: number[]; filas: Celda[][]; /** Fila (desde 1) con los títulos de columnas: queda fija y con filtros. */ cabecera?: number }
export interface Libro { archivo: string; hojas: HojaExcel[] }

const CUENTA_COMO: Record<Flujo, string> = { salida: 'Gasto', interno: 'Entre mis cuentas', entrada: 'Dinero recibido', anulado: 'Anulado', revisar: 'Por revisar' };
const texto = (v: string | null): Celda => ({ v }), dinero = (v: number, fuerte = false): Celda => ({ v, t: 'dinero', fuerte });
const cabecera = (...l: string[]): Celda[] => l.map((v) => ({ v, t: 'cabecera' }));
const archivo = (s: string) => `mis-gastos-${s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`;

function hojaMovimientos(l: Vista[]): HojaExcel {
  const filas: Celda[][] = [cabecera('Fecha', 'Nombre', 'Monto', 'Suma como gasto', 'Cuenta como', 'Cuenta o tarjeta', 'Detalle', 'Costo', 'Hora')];
  for (const m of [...l].reverse()) filas.push([
    { v: m.fecha, t: 'fecha' }, texto(m.titulo), dinero(m.centavos), dinero(m.gastoCentavos), texto(CUENTA_COMO[m.flujo]),
    texto(m.ruta ? `${m.ruta.de} → ${m.ruta.a}` : m.medio), texto(m.detalle), dinero(m.costoCentavos), texto(m.hora?.slice(0, 5) ?? null),
  ]);
  // SUBTOTAL suma solo lo visible: si en Excel se filtra por comercio, el total se ajusta.
  if (l.length) filas.push([{ v: 'Total', fuerte: true }, texto(null), texto(null), { ...dinero(l.reduce((s, m) => s + m.gastoCentavos, 0), true), formula: `SUBTOTAL(109,D2:D${l.length + 1})` }]);
  return { nombre: 'Movimientos', anchos: [14, 23, 12, 17, 18, 32, 26, 10, 8], filas, cabecera: 1 };
}

export function libroDeReporte(p: Periodo, t: Tramo, r: Reporte, l: Vista[]): Libro {
  const nombre = mayusculaInicial(nombreTramo(p, t));
  const resumen: Celda[][] = [
    [{ v: 'Mis gastos', t: 'titulo' }], [texto(nombre)], [],
    cabecera('Resumen', 'Monto', ''),
    [{ v: 'Gasto total', fuerte: true }, dinero(r.gasto, true)],
    [texto('Consumos con tarjeta'), dinero(r.tarjetas), texto('Incluidos en el gasto')],
    [texto('Gastos en efectivo anotados'), dinero(r.efectivo), texto('Incluidos en el gasto')],
    [texto('Entre mis cuentas'), dinero(r.entreCuentas), texto('No es gasto')],
    [texto('Pagos de mis tarjetas'), dinero(r.pagosTarjeta), texto('No es gasto')],
    [texto('Dinero que recibí'), dinero(r.entradas), texto('No es gasto')],
  ];
  if (r.porRevisar) resumen.push([texto('Movimientos por revisar'), { v: r.porRevisar, t: 'numero' }, texto('Todavía no suman')]);
  for (const [titulo, unidad, lista] of [['En qué se fue', 'Veces', r.porComercio], ['Por tarjeta', 'Consumos', r.porTarjeta]] as const) {
    if (lista.length) resumen.push([], cabecera(titulo, 'Monto', unidad), ...lista.map((x) => [texto(x.nombre), dinero(x.centavos), { v: x.veces, t: 'numero' } as Celda]));
  }
  const hojas: HojaExcel[] = [{ nombre: 'Resumen', anchos: [34, 14, 22], filas: resumen }, hojaMovimientos(l)];
  if (r.barras.length) {
    const meses = r.barras.some((b) => b.desde !== b.hasta);
    hojas.push({ nombre: meses ? 'Por mes' : 'Por día', anchos: [28, 14], cabecera: 1,
      filas: [cabecera(meses ? 'Mes' : 'Día', 'Gasto'), ...r.barras.map((b) => [texto(mayusculaInicial(meses ? nombreTramo('mes', b) : nombreDia(b.desde))), dinero(b.centavos)])] });
  }
  return { archivo: archivo(nombre), hojas };
}

export const libroDeMovimientos = (t: Tramo, l: Vista[]): Libro => ({ archivo: archivo(`movimientos ${nombreTramo('mes', t)}`), hojas: [hojaMovimientos(l)] });

// --- El archivo .xlsx: un zip con unas pocas hojas XML. ---

const xml = (s: string) => s.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const columna = (i: number) => String.fromCharCode(65 + i);
const diaExcel = (f: string) => Date.parse(`${f}T00:00:00Z`) / 86400000 + 25569;

/** Posiciones en `cellXfs` de `ESTILOS`. */
const estilo = (c: Celda) => (c.t === 'titulo' ? 6 : c.t === 'cabecera' ? 5 : c.t === 'fecha' ? 2 : c.t === 'dinero' ? (c.fuerte ? 4 : 1) : c.fuerte ? 3 : 0);
const ESTILOS = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF7A1F4B"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF7A1F4B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function hojaXml(h: HojaExcel, primera: boolean): string {
  const filas = h.filas.map((f, i) => `<row r="${i + 1}">${f.map((c, j) => {
    const en = `r="${columna(j)}${i + 1}" s="${estilo(c)}"`;
    if (c.v === null) return '';
    // Los textos van como texto: aunque un nombre empiece con "=", Excel no lo ejecuta.
    if (typeof c.v === 'string' && c.t !== 'fecha') return `<c ${en} t="inlineStr"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>`;
    const n = c.t === 'fecha' ? diaExcel(String(c.v)) : c.t === 'dinero' ? Number(c.v) / 100 : c.v;
    return `<c ${en}>${c.formula ? `<f>${c.formula}</f>` : ''}<v>${n}</v></c>`;
  }).join('')}</row>`).join('');
  const ancho = h.anchos.length, k = h.cabecera, datos = h.filas.length - (h.filas.at(-1)?.[0]?.v === 'Total' ? 1 : 0);
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${primera ? ' tabSelected="1"' : ''}>${k ? `<pane ySplit="${k}" topLeftCell="A${k + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${filas}</sheetData>${k ? `<autoFilter ref="A${k}:${columna(ancho - 1)}${Math.max(datos, k)}"/>` : ''}<pageSetup orientation="${ancho > 4 ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`;
}

const TABLA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function comprimir(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
async function zip(partes: [string, string][]): Promise<Uint8Array<ArrayBuffer>> {
  const trozos: Uint8Array<ArrayBuffer>[] = [], indice: Uint8Array<ArrayBuffer>[] = [];
  let pos = 0;
  const cuerpo = (firma: number, campos: [2 | 4, number][], nombre: Uint8Array) => {
    const b = new Uint8Array(4 + campos.reduce((s, [n]) => s + n, 0) + nombre.length), v = new DataView(b.buffer);
    v.setUint32(0, firma, true);
    let i = 4;
    for (const [n, x] of campos) { if (n === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += n; }
    b.set(nombre, i);
    return b;
  };
  for (const [nombre, contenido] of partes) {
    const n = new TextEncoder().encode(nombre), claro = new TextEncoder().encode(contenido), corto = await comprimir(claro), datos = corto ?? claro;
    // Versión, UTF-8, método, hora y fecha fijas (1-ene-2026), suma, tamaños y largo del nombre.
    const comun: [2 | 4, number][] = [[2, 20], [2, 0x800], [2, corto ? 8 : 0], [2, 0], [2, 0x5c21], [4, crc32(claro)], [4, datos.length], [4, claro.length], [2, n.length], [2, 0]];
    const local = cuerpo(0x04034b50, comun, n);
    indice.push(cuerpo(0x02014b50, [[2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]], n));
    trozos.push(local, datos);
    pos += local.length + datos.length;
  }
  const largo = indice.reduce((s, x) => s + x.length, 0);
  const fin = cuerpo(0x06054b50, [[2, 0], [2, 0], [2, partes.length], [2, partes.length], [4, largo], [4, pos], [2, 0]], new Uint8Array(0));
  return new Uint8Array(await new Blob([...trozos, ...indice, fin]).arrayBuffer());
}

export function hacerExcel(l: Libro): Promise<Uint8Array<ArrayBuffer>> {
  const O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const c = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const filtros = l.hojas.map((h, i) => (h.cabecera ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${h.nombre}'!$A$${h.cabecera}:$${columna(h.anchos.length - 1)}$${Math.max(h.filas.length - (h.filas.at(-1)?.[0]?.v === 'Total' ? 1 : 0), h.cabecera)}</definedName>` : '')).join('');
  return zip([
    ['[Content_Types].xml', `${c}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/>${l.hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${c}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${c}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${O}"><sheets>${l.hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filtros ? `<definedNames>${filtros}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `${c}<Relationships xmlns="${P}/relationships">${l.hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${l.hojas.length + 1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', c + ESTILOS],
    ...l.hojas.map((h, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, c + hojaXml(h, i === 0)]),
  ]);
}

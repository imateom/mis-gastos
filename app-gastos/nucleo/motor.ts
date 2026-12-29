import type { Almacen } from '../../lector-avisos/src/aviso.ts';
import { VERSION_LECTOR, type Movimiento } from '../../lector-avisos/src/lector.ts';
import type { Frecuencia, Totales } from '../../lector-avisos/src/reportes.ts';
import type { Manual } from './efectivo.ts';
import { anterior, esFecha, hoyEcuador, sumarDias, tramo, vecino, type Periodo, type Tramo } from './fechas.ts';
import { MARGEN_DIAS, conEfectivo, resumir, nombreGasto, vistas, type Guardado } from './reporte.ts';
import { cuentasConocidas, type Conocida } from './ruta.ts';
import type { Correccion, Reporte, Vista, Yo } from './tipos.ts';

/** El programa que la persona instaló en su Gmail. */
export interface Programa { direccion: string; clave: string }
/** O su cuenta de Google, con el permiso que da en el teléfono. */
export interface Cuenta { google: string }
export type Fuente = Programa | Cuenta;
export const esPrograma = (f: Fuente | null): f is Programa => !!f && 'direccion' in f;

/** Todo lo que la app guarda en el teléfono, de una sola persona. Se guarda siempre entero y cifrado. */
export interface Datos {
  version: 1;
  nombre: string;
  cuentasPropias: string[];
  fuente: Fuente | null;
  cursor: string | null;
  revisado: string | null;
  ultimoAviso: string | null;
  movimientos: Record<string, Movimiento>;
  correcciones: Record<string, Correccion>;
  sinLeer: Record<string, { de: string; asunto: string; recibido: string }>;
  /** Con qué versión del lector se leyeron los avisos. Falta en los datos anteriores a la 2. */
  lector?: number;
  /** Desde qué día pidió la persona sus avisos. Falta en los datos anteriores a la 0.3. */
  desde?: string | null;
  /** Gastos en efectivo que la persona anotó. Falta en los datos anteriores a la 0.2. */
  manuales?: Record<string, Manual>;
  /** Cuándo se hizo la última copia de seguridad. */
  respaldado?: string;
  /** Movimientos que la app cree internos y la persona dijo que sí son gasto: no se pregunta otra vez. */
  confirmadas?: string[];
  /** Cada cuánto la persona pidió recibir el reporte en su Gmail. */
  correo?: Frecuencia[];
}

export const datosNuevos = (nombre: string): Datos => ({
  version: 1, nombre, cuentasPropias: [], fuente: null, cursor: null, revisado: null, ultimoAviso: null, movimientos: {}, correcciones: {}, sinLeer: {},
});

/** Trae una página de avisos y los pasa al almacén. */
export type Recoger = (f: Fuente, cursor: string | null, desde: string | null, a: Almacen) => Promise<{ cursor: string; faltan: boolean }>;

/** Manda los totales y los gastos al programa de Gmail, que deja los reportes en el buzón de la persona. Sin frecuencias, los apaga. */
export type Programar = (f: Programa, frecuencias: Frecuencia[], totales: Totales[], probar?: boolean) => Promise<void>;
const PERIODO = { semanal: 'semana', mensual: 'mes', trimestral: 'trimestre', anual: 'anio' } as const;

const PAGINAS = 400;
/** Segundos entre intentos cuando Google no responde: pocos al empezar, más si la carga ya venía avanzando. */
const AL_EMPEZAR = [2], A_MEDIAS = [2, 5, 15, 30];
const esperar = (s: number) => new Promise<void>((si) => { setTimeout(si, s * 1000); });
/** En cada teléfono hay una sola persona. */
export const PERSONA = 'yo';

export class Motor {
  private datos: Datos;
  private guardar: (d: Datos) => Promise<void>;
  private recoger: Recoger;
  private programar: Programar;
  /** Lo último que recibió el programa de Gmail, para no mandar lo mismo cada vez. */
  private mandado = '';
  private fallaCorreo: string | null = null;
  private conocidas: { de: Datos['movimientos']; lista: Conocida[] } | null = null;
  private dudas: { de: Datos; lista: Vista[] } | null = null;
  private enMarcha: Promise<void> | null = null;
  private fila: Promise<void> = Promise.resolve();
  private cerrado = false;
  /** Cambia al conectar o desconectar: una lectura vieja se detiene en la página en que va. */
  private turno = 0;
  /** Avisos leídos en una revisión larga que todavía no termina. */
  private leidos: number | null = null;
  private esperar: (segundos: number) => Promise<void>;
  private oyentes = new Set<() => void>();

  constructor(datos: Datos, guardar: (d: Datos) => Promise<void>, recoger: Recoger, programar: Programar = async () => {}, espera = esperar) {
    this.datos = datos;
    this.guardar = guardar;
    this.recoger = recoger;
    this.programar = programar;
    this.esperar = espera;
  }

  /** Avisa cuando cambian los datos, para refrescar la pantalla. */
  escuchar(f: () => void): () => void {
    this.oyentes.add(f);
    return () => { this.oyentes.delete(f); };
  }

  /** Primero se guarda y solo después cambia lo que se ve: si no se pudo guardar, no se finge que sí. */
  private cambiar(c: (d: Datos) => Partial<Datos>): Promise<void> {
    return this.enFila(async (d) => {
      const nuevos = { ...d, ...c(d) };
      await this.guardar(nuevos);
      this.datos = nuevos;
      for (const f of this.oyentes) f();
    });
  }

  /** Los cambios van de uno en uno, para que una corrección no se pierda si justo llegan avisos. */
  enFila(f: (d: Datos) => Promise<void>): Promise<void> {
    const r = this.fila.then(() => {
      if (this.cerrado) throw new Error('Vuelve a entrar.');
      return f(this.datos);
    });
    this.fila = r.catch(() => {});
    return r;
  }

  /** Al salir se termina lo que se estaba guardando y nada más se escribe. */
  cerrar(): Promise<void> {
    this.cerrado = true;
    return this.fila;
  }

  yo(): Yo {
    const d = this.datos;
    return {
      nombre: d.nombre, cuentasPropias: d.cuentasPropias,
      gmail: { conectado: !!d.fuente, google: d.fuente && !esPrograma(d.fuente) ? d.fuente.google : null, desde: this.primero(), revisado: d.revisado, ultimoAviso: d.ultimoAviso, leidos: this.leidos },
      sinLeer: Object.values(d.sinLeer).sort((a, b) => b.recibido.localeCompare(a.recibido)).slice(0, 20),
      correo: d.correo ?? [], fallaCorreo: this.fallaCorreo,
      sinCopia: Object.values(d.manuales ?? {}).filter((g) => !d.respaldado || g.cambiado > d.respaldado).length,
    };
  }

  async cambiarYo(nombre: string, cuentas: string[]): Promise<void> {
    if (nombre.trim().length < 3) throw new Error('Escribe tu nombre completo.');
    // Con menos de 4 no se distingue de la cuenta de otra persona; las que ya estaban guardadas se respetan.
    if (cuentas.some((c) => !/^\d{4,20}$/.test(c) && !this.datos.cuentasPropias.includes(c))) throw new Error('De cada cuenta escribe solo los últimos números, al menos 4.');
    await this.cambiar(() => ({ nombre: nombre.trim(), cuentasPropias: [...new Set(cuentas)] }));
  }

  movimientos(t: Tramo): Vista[] {
    const d = this.datos, desde = sumarDias(t.desde, -MARGEN_DIAS), hasta = sumarDias(t.hasta, MARGEN_DIAS);
    const l: Guardado[] = [];
    for (const [id, m] of Object.entries(d.movimientos)) if (m.fecha >= desde && m.fecha <= hasta) l.push({ ...m, id });
    const persona = { nombres: [d.nombre], cuentasPropias: d.cuentasPropias }, correcciones = new Map(Object.entries(d.correcciones));
    // Un aviso de otra fecha puede ser el que dice de qué banco es una cuenta.
    if (this.conocidas?.de !== d.movimientos) this.conocidas = { de: d.movimientos, lista: cuentasConocidas(Object.values(d.movimientos)) };
    const v = vistas(l, persona, correcciones, t, this.conocidas.lista), manuales = d.manuales ?? {};
    if (!Object.keys(manuales).length) return v;
    const retiros: Guardado[] = [];
    for (const [id, m] of Object.entries(d.movimientos)) if (m.tipo === 'retiro' || m.tipo === 'retiro_fallido') retiros.push({ ...m, id });
    return conEfectivo(v, vistas(retiros, persona, correcciones, { desde: '', hasta: '9' }), manuales, t);
  }

  reporte(p: Periodo, t: Tramo, hoy: string): Reporte {
    const antes = anterior(p, t, hoy);
    let primero: string | null = null;
    for (const m of Object.values(this.datos.movimientos)) if (!primero || m.fecha < primero) primero = m.fecha;
    return resumir(this.movimientos(t), primero && primero <= antes.desde ? this.movimientos(antes) : null, t);
  }

  async corregir(id: string, c: Correccion | null): Promise<void> {
    if (!this.datos.movimientos[id]) throw new Error('Ese movimiento ya no existe.');
    await this.cambiar((d) => {
      const { [id]: _, ...resto } = d.correcciones;
      return { correcciones: c ? { ...resto, [id]: c } : resto, ...(c === 'salida' ? { confirmadas: [...new Set([...(d.confirmadas ?? []), id])] } : {}) };
    });
  }

  /** Marcados como gasto cuando la app aún no reconocía las cuentas propias, y que ahora entiende como internos. */
  dudosas(d = this.datos): Vista[] {
    if (this.dudas?.de === d) return this.dudas.lista;
    let lista: Vista[] = [];
    if (Object.values(d.correcciones).includes('salida')) {
      const si = new Set(d.confirmadas), todos = Object.entries(d.movimientos).map(([id, m]) => ({ ...m, id }));
      lista = vistas(todos, { nombres: [d.nombre], cuentasPropias: d.cuentasPropias }, new Map(Object.entries(d.correcciones)), { desde: '', hasta: '9' })
        .filter((v) => v.corregido && v.flujo === 'salida' && v.leido === 'interno' && !si.has(v.id));
    }
    this.dudas = { de: d, lista };
    return lista;
  }
  /** `internas`: se quita la marca de gasto. Si no, se conserva y no se vuelve a preguntar. */
  async resolverDudosas(ids: string[], internas: boolean): Promise<void> {
    const elegidas = new Set(ids);
    await this.cambiar((d) => (internas
      ? { correcciones: Object.fromEntries(Object.entries(d.correcciones).filter(([id]) => !elegidas.has(id))) }
      : { confirmadas: [...new Set([...(d.confirmadas ?? []), ...ids])] }));
  }

  /** Guarda un gasto en efectivo. Con `id` cambia uno ya anotado. */
  async anotar(g: { centavos: number | null; que: string; fecha: string }, hoy: string, id: string = `mano-${crypto.randomUUID()}`): Promise<void> {
    const { centavos, fecha } = g, que = g.que.trim().replace(/\s+/g, ' ');
    if (!centavos) throw new Error('Escribe cuánto gastaste, por ejemplo 1,50.');
    if (!que) throw new Error('Escribe en qué gastaste.');
    if (que.length > 60) throw new Error('Escribe en qué gastaste con menos palabras.');
    if (!esFecha(fecha) || fecha > hoy) throw new Error('Elige una fecha que no sea futura.');
    await this.cambiar((d) => ({ manuales: { ...d.manuales, [id]: { fecha, centavos, que: que.charAt(0).toLocaleUpperCase('es') + que.slice(1), cambiado: new Date().toISOString() } } }));
  }
  async borrarAnotado(id: string): Promise<void> {
    await this.cambiar((d) => {
      const { [id]: _, ...manuales } = d.manuales ?? {};
      return { manuales };
    });
  }
  async copiaHecha(cuando: string): Promise<void> {
    await this.cambiar(() => ({ respaldado: cuando }));
  }

  /** Lee solo la primera página; `revisar` trae el resto. La conexión se guarda solo si funcionó. Cambiarla vuelve a leer desde el inicio; los repetidos no se duplican. */
  async conectar(f: Fuente, desde: string | null = null): Promise<void> {
    const antes = this.datos.fuente;
    this.turno++;
    await this.enMarcha?.catch(() => {});
    await (this.enMarcha = this.ir(f, null, 1, desde).finally(() => { this.enMarcha = null; }));
    // El programa anterior seguiría mandando reportes viejos.
    if (esPrograma(antes) && !(esPrograma(f) && antes.direccion === f.direccion) && this.datos.correo?.length) await this.programar(antes, [], []).catch(() => {});
    // Con el botón de Google nadie deja el reporte en el buzón.
    if (!esPrograma(f) && this.datos.correo?.length) await this.cambiar(() => ({ correo: [] }));
    this.mandado = '';
  }
  /** El día elegido o, si es anterior, el del movimiento más antiguo. */
  private primero(): string | null {
    const { desde, movimientos } = this.datos;
    return Object.values(movimientos).reduce<string | null>((a, m) => (!a || m.fecha < a ? m.fecha : a), desde ?? null);
  }
  /** Con la misma conexión, vuelve a leer desde un día anterior. Lo que ya está y lo corregido se conserva. */
  async masAtras(desde: string): Promise<void> {
    const { fuente } = this.datos, ya = this.primero();
    if (!fuente) throw new Error('Primero conecta tu Gmail.');
    if (ya && desde >= ya) throw new Error('Ya tienes movimientos desde antes de esa fecha. Elige más tiempo.');
    await this.conectar(fuente, desde);
  }
  async desconectar(): Promise<void> {
    if (this.datos.correo?.length) await this.elegirCorreo([]);
    this.turno++;
    await this.enMarcha?.catch(() => {});
    await this.cambiar(() => ({ fuente: null, cursor: null, revisado: null }));
  }

  /** El período en curso y el anterior de cada frecuencia, con los mismos números de los reportes. */
  private totales(frecuencias: Frecuencia[], hoy: string): Totales[] {
    return frecuencias.flatMap((frecuencia) => {
      const p = PERIODO[frecuencia], ahora = tramo(p, hoy);
      return [ahora, vecino(p, ahora, -1)].map((t): Totales => {
        // El correo sale con el período cerrado: se compara con el anterior completo.
        const r = this.reporte(p, t, sumarDias(t.hasta, 1));
        const corto = p === 'semana' || p === 'mes', todos = this.movimientos(t).filter((v) => v.gastoCentavos > 0).reverse();
        // Si no caben todos, van los más grandes, siempre en orden de fecha.
        const van = new Set([...todos].sort((a, b) => b.gastoCentavos - a.gastoCentavos).slice(0, corto ? 200 : 15));
        return {
          frecuencia, desde: t.desde, hasta: t.hasta, gasto: r.gasto, gastoAnterior: r.gastoAnterior, tarjetas: r.tarjetas, efectivo: r.efectivo,
          entreCuentas: r.entreCuentas, pagosTarjeta: r.pagosTarjeta, entradas: r.entradas, porRevisar: r.porRevisar,
          comercios: r.porComercio.slice(0, 5).map(({ nombre, centavos }) => ({ nombre, centavos })),
          gastos: todos.filter((v) => van.has(v)).map((v) => ({ fecha: v.fecha, nombre: nombreGasto(v), centavos: v.gastoCentavos })),
          otrosGastos: todos.length - van.size,
          meses: corto ? [] : r.barras.filter((b) => b.desde <= hoy).map(({ desde, centavos }) => ({ desde, centavos })),
        };
      });
    });
  }
  /** Primero se arregla el programa de Gmail y solo después se guarda: así la pantalla dice lo que de verdad pasa. */
  async elegirCorreo(frecuencias: Frecuencia[], hoy = hoyEcuador()): Promise<void> {
    const { fuente } = this.datos;
    if (!esPrograma(fuente)) throw new Error('El reporte por correo necesita el programa de Gmail.');
    try { await this.programar(fuente, frecuencias, this.totales(frecuencias, hoy)); } catch (e) {
      // Si el programa ya no existe o cambió su clave, no hay nada que apagar.
      if (frecuencias.length || !['direccion', 'clave', 'version'].includes((e as { codigo?: string }).codigo ?? '')) throw e;
    }
    this.mandado = '';
    this.fallaCorreo = null;
    await this.cambiar(() => ({ correo: frecuencias }));
  }
  async probarCorreo(hoy = hoyEcuador()): Promise<void> {
    const { fuente, correo } = this.datos;
    if (!esPrograma(fuente) || !correo?.length) throw new Error('Primero elige cada cuánto quieres el reporte.');
    await this.programar(fuente, correo, this.totales(correo, hoy), true);
  }
  /** Después de cada revisión. Si falla, los avisos ya quedaron guardados y se intenta la próxima vez. */
  async actualizarCorreo(hoy = hoyEcuador()): Promise<void> {
    const { fuente, correo } = this.datos;
    if (!esPrograma(fuente) || !correo?.length || this.cerrado) return;
    const t = this.totales(correo, hoy), nuevo = JSON.stringify(t);
    if (nuevo === this.mandado) return;
    try { await this.programar(fuente, correo, t); this.mandado = nuevo; this.fallaCorreo = null; } catch (e) { this.fallaCorreo = (e as Error).message; }
    for (const f of this.oyentes) f();
  }

  /** Dos pedidos a la vez comparten la misma revisión. */
  revisar(): Promise<void> {
    const { fuente, cursor, lector, movimientos, desde: elegido } = this.datos;
    if (!fuente) return Promise.resolve();
    // Si el lector mejoró, se lee todo otra vez desde el día elegido o, si no se sabe, desde el movimiento más antiguo. Las correcciones van aparte y se conservan.
    const releer = lector !== VERSION_LECTOR;
    const desde = releer ? elegido ?? Object.values(movimientos).reduce<string | null>((a, m) => (!a || m.fecha < a ? m.fecha : a), null) : null;
    return (this.enMarcha ??= this.ir(fuente, releer ? null : cursor, PAGINAS, desde).finally(() => { this.enMarcha = null; }));
  }

  /** Un corte con Google suele pasar solo: se repite la misma página antes de rendirse. Lo que debe arreglar la persona falla enseguida. */
  private async insistir<T>(turno: number, avanzo: boolean, pagina: () => Promise<T>): Promise<T | null> {
    const pausas = avanzo ? A_MEDIAS : AL_EMPEZAR;
    for (let i = 0; ; i++) {
      try { return await pagina(); } catch (e) {
        if ((e as { codigo?: string }).codigo !== 'google') throw e;
        if (i === pausas.length) throw avanzo ? new Error('Google dejó de responder. Lo que ya se trajo está guardado: al volver a abrir la app, sigue donde quedó.') : e;
      }
      await this.esperar(pausas[i]);
      if (turno !== this.turno || this.cerrado) return null;
    }
  }

  private async ir(fuente: Fuente, cursor: string | null, paginas = PAGINAS, desde: string | null = null) {
    const turno = this.turno;
    // Al empezar de cero, los correos sin leer se vuelven a mirar: los que siguen sin entenderse regresan solos a la lista.
    let leidos = 0, deCero = cursor === null;
    try {
      for (let i = 0; i < paginas; i++) {
        const nuevos: Record<string, Movimiento> = {}, sin: Datos['sinLeer'] = {}, ahora = new Date().toISOString(), actual = cursor;
        let hayNuevos = false;
        const r = await this.insistir(turno, i > 0, () => this.recoger(fuente, actual, desde, {
          guardarMovimiento: async (_p, h, m) => { leidos++; const nuevo = !this.datos.movimientos[h] && !nuevos[h]; hayNuevos ||= nuevo; nuevos[h] = m; return nuevo; },
          guardarPorRevisar: async (_p, h, a) => { if (deCero || !this.datos.sinLeer[h]) sin[h] = { ...a, recibido: this.datos.sinLeer[h]?.recibido ?? ahora }; },
        }));
        if (!r || turno !== this.turno) return;
        // Movimientos y cursor se guardan juntos: si algo falla, la página entera se repite.
        cursor = r.cursor;
        const siguiente = r.cursor, inicio = deCero;
        deCero = false;
        this.leidos = r.faltan ? leidos : null;
        await this.cambiar((d) => ({
          fuente, cursor: siguiente, ...(inicio && desde ? { desde } : {}), revisado: ahora, lector: VERSION_LECTOR, ultimoAviso: hayNuevos ? ahora : d.ultimoAviso,
          movimientos: { ...d.movimientos, ...nuevos }, sinLeer: Object.fromEntries(Object.entries({ ...(inicio ? {} : d.sinLeer), ...sin }).filter(([h]) => !nuevos[h])),
        }));
        if (!r.faltan) return;
      }
    } finally {
      if (this.leidos !== null) { this.leidos = null; for (const f of this.oyentes) f(); }
    }
  }
}

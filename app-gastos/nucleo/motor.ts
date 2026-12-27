import type { Almacen } from '../../lector-avisos/src/aviso.ts';
import { VERSION_LECTOR, type Movimiento } from '../../lector-avisos/src/lector.ts';
import type { Manual } from './efectivo.ts';
import { anterior, esFecha, sumarDias, type Periodo, type Tramo } from './fechas.ts';
import { MARGEN_DIAS, conEfectivo, resumir, vistas, type Guardado } from './reporte.ts';
import type { Correccion, Reporte, Vista, Yo } from './tipos.ts';

export interface Fuente { direccion: string; clave: string }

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
}

export const datosNuevos = (nombre: string): Datos => ({
  version: 1, nombre, cuentasPropias: [], fuente: null, cursor: null, revisado: null, ultimoAviso: null, movimientos: {}, correcciones: {}, sinLeer: {},
});

/** Trae una página de avisos y los pasa al almacén. */
export type Recoger = (f: Fuente, cursor: string | null, desde: string | null, a: Almacen) => Promise<{ cursor: string; faltan: boolean }>;

const PAGINAS = 400;
/** En cada teléfono hay una sola persona. */
export const PERSONA = 'yo';

export class Motor {
  private datos: Datos;
  private guardar: (d: Datos) => Promise<void>;
  private recoger: Recoger;
  private enMarcha: Promise<void> | null = null;
  private fila: Promise<void> = Promise.resolve();
  private cerrado = false;
  /** Cambia al conectar o desconectar: una lectura vieja se detiene en la página en que va. */
  private turno = 0;
  /** Avisos leídos en una revisión larga que todavía no termina. */
  private leidos: number | null = null;
  private oyentes = new Set<() => void>();

  constructor(datos: Datos, guardar: (d: Datos) => Promise<void>, recoger: Recoger) {
    this.datos = datos;
    this.guardar = guardar;
    this.recoger = recoger;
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
      gmail: { conectado: !!d.fuente, revisado: d.revisado, ultimoAviso: d.ultimoAviso, leidos: this.leidos },
      sinLeer: Object.values(d.sinLeer).sort((a, b) => b.recibido.localeCompare(a.recibido)).slice(0, 20),
      sinCopia: Object.values(d.manuales ?? {}).filter((g) => !d.respaldado || g.cambiado > d.respaldado).length,
    };
  }

  async cambiarYo(nombre: string, cuentas: string[]): Promise<void> {
    if (nombre.trim().length < 3) throw new Error('Escribe tu nombre completo.');
    if (cuentas.some((c) => !/^\d{3,20}$/.test(c))) throw new Error('De cada cuenta escribe solo los últimos números, al menos 3.');
    await this.cambiar(() => ({ nombre: nombre.trim(), cuentasPropias: [...new Set(cuentas)] }));
  }

  movimientos(t: Tramo): Vista[] {
    const d = this.datos, desde = sumarDias(t.desde, -MARGEN_DIAS), hasta = sumarDias(t.hasta, MARGEN_DIAS);
    const l: Guardado[] = [];
    for (const [id, m] of Object.entries(d.movimientos)) if (m.fecha >= desde && m.fecha <= hasta) l.push({ ...m, id });
    const persona = { nombres: [d.nombre], cuentasPropias: d.cuentasPropias }, correcciones = new Map(Object.entries(d.correcciones));
    const v = vistas(l, persona, correcciones, t), manuales = d.manuales ?? {};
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
      return { correcciones: c ? { ...resto, [id]: c } : resto };
    });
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
    this.turno++;
    await this.enMarcha?.catch(() => {});
    await (this.enMarcha = this.ir(f, null, 1, desde).finally(() => { this.enMarcha = null; }));
  }
  async desconectar(): Promise<void> {
    this.turno++;
    await this.enMarcha?.catch(() => {});
    await this.cambiar(() => ({ fuente: null, cursor: null, revisado: null }));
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

  private async ir(fuente: Fuente, cursor: string | null, paginas = PAGINAS, desde: string | null = null) {
    const turno = this.turno;
    // Al empezar de cero, los correos sin leer se vuelven a mirar: los que siguen sin entenderse regresan solos a la lista.
    let leidos = 0, deCero = cursor === null;
    try {
      for (let i = 0; i < paginas; i++) {
        const nuevos: Record<string, Movimiento> = {}, sin: Datos['sinLeer'] = {}, ahora = new Date().toISOString();
        let hayNuevos = false;
        const r = await this.recoger(fuente, cursor, desde, {
          guardarMovimiento: async (_p, h, m) => { leidos++; const nuevo = !this.datos.movimientos[h] && !nuevos[h]; hayNuevos ||= nuevo; nuevos[h] = m; return nuevo; },
          guardarPorRevisar: async (_p, h, a) => { if (deCero || !this.datos.sinLeer[h]) sin[h] = { ...a, recibido: this.datos.sinLeer[h]?.recibido ?? ahora }; },
        });
        if (turno !== this.turno) return;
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

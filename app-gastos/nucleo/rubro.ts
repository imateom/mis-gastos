import type { Vista } from './tipos.ts';

/** De qué tipo de gasto parece ser, para mostrar un ícono. Se adivina por el nombre y no cambia ninguna cuenta. */
export type Rubro = 'super' | 'comida' | 'cafe' | 'pan' | 'transporte' | 'auto' | 'salud' | 'ropa' | 'servicio' | 'ocio' | 'estudio' | 'compra' | 'cajero' | 'persona' | 'propio' | 'tarjeta' | 'entrada';

/** En orden: gana la primera que encaje. Por eso "Uber Eats" va antes que "Uber". */
const PISTAS: [Rubro, RegExp][] = [
  ['pan', /\b(pan|panes|panaderia|pasteleria|reposteria)\b/],
  ['cafe', /\b(cafe|cafes|cafeteria|coffee|starbucks|heladeria|helados?|juan valdez)\b/],
  ['comida', /\b(eats|pedidos ?ya\w*|rappi|restaurante?s?|comida|almuerzos?|desayunos?|cenas?|meriendas?|food|kfc|mcdonald\w*|burger|pizz\w+|sushi|pollos?|asad\w+|parrilla\w*|cevich\w+|marisqueria|hamburgues\w+|salchipapas?)\b/],
  ['super', /\b(super|supermercados?|supermaxi|megamaxi|gran aki|aki|tuti|tia|coral|comisariato|minimarket|market|mercado|abarrotes|viveres|frutas?|verduras?|despensa)\b/],
  ['auto', /\b(gasolin\w+|combustible|primax|petroecuador|petrocomercial|terpel|estacion de servicio|lavadora de autos|mecanica|llantas?|repuestos)\b/],
  ['transporte', /\b(uber|cabify|indrive\w*|didi|taxi\w*|transportes?|tranvia|bus|buses|peajes?|parqueo|parqueadero|parking|rides?|pasajes?|terminal|aerolinea\w*|latam|avianca)\b/],
  ['salud', /\b(farmacias?|fybeca|medicity|cruz azul|sana sana|clinica|hospital|laboratorios?|dental|dentista|odontolog\w+|medic[ao]s?|medicinas?|doctora?|optica|salud)\b/],
  ['servicio', /\b(internet|netlife|cnt|etapa|centrosur|claro|movistar|tuenti|recargas?|luz|agua|telefono|telefonia|electrica|seguros?|arriendo|municipio|sri)\b/],
  ['ocio', /\b(netflix|spotify|disney|hbo|max|youtube|steam|playstation|xbox|nintendo|cine|cines|cinemark|multicines|supercines|prime|gimnasio|gym|bar|discoteca)\b/],
  ['ropa', /\b(ropa|zapat\w+|calzado|moda|boutique|de prati|deprati|etafashion|zara|marathon)\b/],
  ['estudio', /\b(libreria|libros?|papeleria|universidad|colegio|escuela|matricula|cursos?|udemy|coursera)\b/],
];

export function rubro(v: Pick<Vista, 'titulo' | 'tipo' | 'flujo'>): Rubro {
  if (v.tipo === 'pago_tarjeta' || v.tipo === 'pago_tarjeta_recibido') return 'tarjeta';
  if (v.flujo === 'interno') return 'propio';
  if (v.tipo === 'retiro') return 'cajero';
  if (v.flujo === 'entrada') return 'entrada';
  // El nombre de una transferencia es el de una persona o una empresa: no dice en qué se gastó.
  if (v.tipo === 'transferencia') return 'persona';
  const n = v.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return PISTAS.find(([, re]) => re.test(n))?.[0] ?? (v.tipo === 'pago_servicio' || v.tipo === 'cobro' ? 'servicio' : 'compra');
}

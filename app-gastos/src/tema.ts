import { Platform, useColorScheme } from 'react-native';

/** Va incluida en la app: no se pide a ningún servidor. */
export const LETRA = "Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

const claro = {
  fondo: '#f7eff3', campo: '#7a1f4b', sobreCampo: '#ffffff', sobreCampo2: '#f6dbe7', zona: '#ffffff', linea: '#ecdce4',
  tinta: '#241019', tinta2: '#6b4c5a', marca: '#8a2154', sobreMarca: '#ffffff', barra: '#c98aa8', barraViva: '#8a2154', viva: '#f7e3ec',
  entra: '#1c7043', aviso: '#ffe9b0', sobreAviso: '#5c4100', error: '#b3261e',
  /** Del día sin gasto al de más gasto, y la letra que se lee encima. */
  escala: ['#f7eff3', '#f3cfde', '#dd93b5', '#a83c70', '#64123a'], sobreEscala: ['#6b4c5a', '#241019', '#241019', '#ffffff', '#ffffff'], oscuro: false,
};
export type Tema = typeof claro;
const oscuro: Tema = {
  fondo: '#140b10', campo: '#5a1a3b', sobreCampo: '#ffffff', sobreCampo2: '#f6dbe7', zona: '#24161d', linea: '#38222d',
  tinta: '#fbf1f5', tinta2: '#c4a9b5', marca: '#f4a6c8', sobreMarca: '#33071d', barra: '#8d4a69', barraViva: '#f4a6c8', viva: '#38222d',
  entra: '#7fd3a2', aviso: '#3a2c10', sobreAviso: '#ffd98a', error: '#ffb4ab',
  escala: ['#140b10', '#4a1c33', '#7d2f57', '#cf6f9d', '#fbc6dd'], sobreEscala: ['#c4a9b5', '#fbf1f5', '#ffffff', '#22040f', '#33071d'], oscuro: true,
};
/** En la web manda el tema que fije la página que muestra la app, si fija alguno. */
const fijado = () => (Platform.OS === 'web' ? document.documentElement.dataset.theme : undefined);
export function useTema(): Tema {
  const sistema = useColorScheme();
  return (fijado() ?? sistema) === 'dark' ? oscuro : claro;
}

export function dinero(centavos: number): string {
  const s = String(Math.abs(centavos)).padStart(3, '0');
  return `${centavos < 0 ? '-' : ''}$${s.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.')},${s.slice(-2)}`;
}
export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

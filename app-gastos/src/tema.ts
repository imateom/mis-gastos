import { Platform, useColorScheme } from 'react-native';

const claro = {
  fondo: '#ffffff', campo: '#7a1f4b', sobreCampo: '#ffffff', sobreCampo2: '#f3d6e3', zona: '#f8eff3', linea: '#ead9e1',
  tinta: '#241019', tinta2: '#6b4c5a', marca: '#7a1f4b', sobreMarca: '#ffffff', barra: '#c98aa8', barraViva: '#7a1f4b',
  entra: '#1c7043', aviso: '#fff1c9', sobreAviso: '#4d3800', error: '#b3261e',
};
export type Tema = typeof claro;
const oscuro: Tema = {
  fondo: '#170d12', campo: '#4a1530', sobreCampo: '#ffffff', sobreCampo2: '#ecc4d6', zona: '#26161e', linea: '#3d2631',
  tinta: '#f7ecf1', tinta2: '#c3a5b3', marca: '#f09fc2', sobreMarca: '#33071d', barra: '#8a4a68', barraViva: '#f09fc2',
  entra: '#7fd3a2', aviso: '#45360a', sobreAviso: '#ffe9a8', error: '#ffb4ab',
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

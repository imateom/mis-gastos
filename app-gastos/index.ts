import { registerRootComponent } from 'expo';
import App from './App.tsx';
import { cuidarAlto, esApk } from './src/navegador.ts';

// Deja la app guardada en el teléfono para abrirla sin internet. El APK ya trae sus archivos.
if (process.env.EXPO_PUBLIC_DEMO !== '1' && process.env.NODE_ENV === 'production' && !esApk() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

cuidarAlto();
registerRootComponent(App);

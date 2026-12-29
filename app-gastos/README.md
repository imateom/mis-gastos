# App Mis gastos

App de una sola persona por teléfono. Todo se guarda cifrado dentro del teléfono: no hay servidor, ni cuentas en línea, ni datos compartidos. Los movimientos salen de los avisos que los bancos envían al Gmail de cada persona, con `../lector-avisos` (esa carpeta debe estar al lado de esta).

## Cómo funciona

1. Cada persona publica en su cuenta de Google el programa de `../lector-avisos/gmail`. Solo responde a su clave y solo entrega avisos de bancos.
2. Al abrir la app, `src/telefono.ts` le pide los avisos nuevos y `nucleo/motor.ts` los guarda.
3. `nucleo/reporte.ts` calcula los reportes. Solo `gastoCentavos` suma como gasto: transferencias propias, pagos de tarjeta y anulaciones no suman.

- iPhone: app web agregada a la pantalla de inicio desde Safari. No necesita cuenta de Apple.
- Android: la misma app web, o la misma dentro de un APK hecho con Capacitor (`android/`).

## Partes

- `App.tsx`, `src/`: pantallas (Expo, React Native Web). `src/navegador.ts` tiene lo que depende del teléfono.
- `nucleo/`: fechas, reportes, motor y cifrado, sin pantallas. `ejemplo.ts` son los datos inventados.
- `armar.mjs`: deja `dist/` lista para cualquier carpeta de un alojamiento estático con https y para abrir sin internet.

## Uso (Node 22.18 o mayor)

    npm run preparar
    npm test
    npm run tipos
    npm run web      # la app, en dist/
    npm run demo     # demostración con datos inventados, en demo/
    npm run pagina   # copia la app a ../docs, que es lo que publica GitHub Pages
    npm run apk      # el APK, en android/app/build/outputs/apk/release/

El APK necesita Node 24, Java 21, el SDK de Android (`ANDROID_HOME`) y la firma (`FIRMA_ANDROID`, ruta de `firma.properties`). La firma no está en este repositorio: es la misma siempre, porque sin ella los teléfonos no aceptan una versión nueva. En cada versión hay que subir `versionCode` en `android/app/build.gradle`.

## Decisiones

- Los datos se cifran con AES-GCM y una llave sacada de la contraseña (PBKDF2, 600.000 vueltas). Si se olvida, no hay forma de recuperarla: hay que borrar los datos y volver a leer Gmail.
- Face ID o huella (`src/cara.ts`): el teléfono entrega un secreto solo tras reconocer a la persona, y con él se descifra la llave de los datos. En la web es una llave de acceso con la extensión PRF (iOS 18 o mayor); en el APK, una llave del almacén de Android que se anula si se registra otra huella (`Huella.java`). La contraseña siempre sirve, y es la que abre las copias.
- La copia de seguridad es el mismo archivo cifrado. Sin copia, los movimientos se vuelven a leer desde Gmail, pero se pierden las correcciones y los gastos anotados a mano. La app avisa cuando hay anotados sin copia.
- Un retiro del cajero cuenta como gasto. Cada gasto en efectivo que se anota se descuenta del retiro más reciente de los últimos 31 días (`nucleo/efectivo.ts`): el gasto pasa al día en que se hizo y no se suma dos veces.
- El Excel se arma dentro del teléfono, sin bibliotecas (`nucleo/excel.ts`), y la vista previa usa el mismo libro. No va cifrado; la app lo dice.
- Reporte por correo: después de cada revisión se mandan los totales y los gastos con fecha, lugar y monto al programa de Gmail (`../lector-avisos/src/reportes.ts`), que deja el reporte en el buzón de la persona al cerrar cada período.
- La página solo puede hablar con Google Apps Script (política CSP en `armar.mjs`).
- En iPhone, Safari y la app de la pantalla de inicio guardan por separado; por eso en Safari solo se muestran los pasos para instalarla.
- iOS puede borrar datos de una app web si falta espacio. La app pide guardado persistente, pero iOS no lo garantiza.
- La app no trabaja cerrada: busca avisos al abrirla y al volver a ella.
- Si Google falla a media carga, `nucleo/motor.ts` repite la misma página (2, 5, 15 y 30 segundos). Si sigue igual, se detiene con lo traído ya guardado y continúa desde ahí al volver a abrir.

## Falta

- Probar en un Android físico.
- Lector de estados de cuenta en PDF.

## Conectar con Google

- `src/google.ts` pide el permiso y `nucleo/gmail.ts` lee los avisos. El botón aparece solo si hay identificador de Google (`ID` en `src/google.ts`; para probar, `EXPO_PUBLIC_GOOGLE_ID`).
- Web: se va a la página de Google y se vuelve con un permiso de una hora. La llave de los datos espera en el teléfono hasta 15 minutos y se borra al volver o al abrir la app.
- APK: `Google.java` pide el permiso a Android, que lo reconoce por el nombre del paquete y la firma.
- Quien ya usa el programa de Gmail (`Codigo.gs`) sigue igual. El reporte por correo solo existe con ese programa.
- `public/acerca.html`, `privacidad.html` y `condiciones.html` son las páginas que Google exige para publicar el registro.

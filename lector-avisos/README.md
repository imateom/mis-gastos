# Lector de avisos

Recibe los correos de aviso que llegan al Gmail de cada persona, saca el movimiento y evita contarlo dos veces. Entidades: JEP, Banco Pichincha, Diners, Titanium y Jardín Azuayo.

## Cómo funciona

1. `gmail/Codigo.gs` vive en la cuenta de Google de cada persona, con permiso de solo lectura, publicado como aplicación web. El teléfono le pide los avisos nuevos con `recoger` (`src/recoger.ts`) y la clave de esa persona. No hace falta computadora ni servidor.
2. `procesarAviso` (`src/aviso.ts`) comprueba con la anotación de Gmail que sí lo envió el banco, lo lee y guarda el movimiento.
3. `leer` (`src/lector.ts`) acepta solo remitentes conocidos y devuelve el movimiento, en centavos y con hora de Ecuador.
4. `conciliar` (`src/conciliar.ts`) recibe los movimientos de UNA persona. Une avisos repetidos, separa las transferencias propias y aplica anulaciones. Para los reportes se suma `gastoCentavos`.

Los avisos de ingreso a la banca y los que traen códigos en el asunto no salen de Gmail. Un correo con código de seguridad se descarta sin guardar nada. De una plantilla desconocida se guardan solo remitente y asunto.

## Uso

    npm install
    npm test        # datos inventados, sin correos reales
    npm run tipos

## Recoger los avisos en el teléfono

    const r = await recoger({ direccion, clave }, cursor);          // sigue desde el cursor
    const r = await recoger({ direccion, clave }, null, '2026-01-01'); // de cero; sin fecha, 30 días
    for (const a of r.avisos) await procesarAviso(a, persona, almacen);

- Llegan hasta 40 avisos por vez, del más antiguo al más nuevo. Si `faltan` es true, hay que volver a llamar.
- Guardar `cursor` solo después de procesar todos los avisos. Si algo falla se repite con el anterior: `guardarMovimiento` debe rechazar una huella ya guardada (es el id del correo en Gmail).
- Si la app no se abre en semanas, sigue desde donde quedó. Si se borra, se vuelve a leer todo desde Gmail.
- Los fallos llegan como `ErrorAlRecoger`. `clave` y `direccion` los corrige la persona; `google` se reintenta.
- `aviso.ts`, `recoger.ts`, `lector.ts`, `texto.ts` y `conciliar.ts` no usan nada de Node: corren en Android y en el navegador del iPhone.

El pedido es un POST de texto simple que sigue la redirección de Google. No hay que agregarle cabeceras: el navegador preguntaría antes (CORS) y Google no contesta esa pregunta.

## Instalar el script (una vez por persona, en una computadora)

1. Entrar a https://script.google.com con la cuenta que recibe los avisos y crear un proyecto.
2. En Configuración del proyecto, activar "Mostrar el archivo de manifiesto appsscript.json en el editor".
3. Reemplazar `Código.gs` y `appsscript.json` por los de la carpeta `gmail/` y guardar.
4. Elegir la función `preparar` y pulsar Ejecutar. Google pide permiso (hay que marcar todas las casillas) y avisa que la app no está verificada, porque el script es propio. El registro muestra la clave y cuántos avisos hay por remitente. Todos deben decir `dmarc=pass`: la app no guarda los que Gmail no confirma.
5. Implementar > Nueva implementación > Aplicación web. Ejecutar como: "Yo". Acceso: "Cualquier usuario", sin exigir cuenta de Google.
6. Copiar la dirección que termina en `/exec` y la clave, y escribirlas en la app.

### Actualizar un script ya instalado

1. Reemplazar los dos archivos por los nuevos y guardar.
2. Ejecutar `preparar` antes de publicar. Si hay permisos nuevos, Google los pide aquí. La clave no cambia.
3. Implementar > Gestionar implementaciones > Editar > Versión nueva > Implementar. Así la dirección no cambia; con "Nueva implementación" sí cambiaría.

### La clave

La dirección acepta llamadas de cualquiera, porque el teléfono no inicia sesión en Google. Lo que protege los avisos es la clave, de 64 caracteres al azar: sin ella el script no mira el correo. Quien la tenga, junto con la dirección, puede leer los avisos de los bancos, incluso los antiguos. No puede leer otros correos, enviar mensajes ni mover dinero. También podría dejar en ese buzón un reporte con totales falsos, pero no un texto cualquiera ni enlaces.

- En Android va en el almacén seguro del sistema. En una app web de iPhone no existe ese almacén: conviene cifrarla con el PIN de la app.
- Si se pierde un teléfono, `cambiarClave` deja sin efecto la anterior de inmediato.

## Reportes por correo

`programarReportes({ direccion, clave }, frecuencias, totales, probar?)` de `src/reportes.ts` guarda el resumen en el script de la persona. Cuando el período cierra, el script deja el reporte en su propio buzón, entre las 7 y las 8 de la mañana.

- Llamarla después de cada revisión, con el período en curso y el anterior de cada frecuencia elegida: `semanal` (de lunes a domingo), `mensual`, `trimestral` y `anual`.
- Salen del teléfono los totales, los cinco comercios con más gasto y los gastos con fecha, lugar y monto. Se borran del script al entregar el reporte.
- Semana y mes llevan todos los gastos, día por día (hasta 200). Trimestre y año llevan el total de cada mes y los 15 gastos más grandes, para que se puedan leer.
- Si la app no se abrió hasta el final, el correo dice hasta qué día tiene datos. Si no se abrió en todo el período, lo avisa.
- La lista de frecuencias reemplaza a la anterior. Vacía, apaga los reportes y borra lo guardado.
- `ErrorAlRecoger` con código `version`: el script instalado es anterior y hay que actualizarlo.
- Permisos: `gmail.insert` solo agrega mensajes al propio buzón, no envía a nadie. `script.scriptapp` permite correr con horario.

## Por qué un script y no conectar Gmail a la app

- Con permiso directo, o con IMAP y una contraseña de aplicación, el teléfono guardaría una llave para leer todo el Gmail de cada persona. Con el script solo recibe correos de los bancos.
- Una app de Google en modo de prueba pierde el permiso a los 7 días. Publicada sin verificar admite 100 personas en total. Para el público, leer Gmail desde un servidor exige verificación y una evaluación de seguridad cada 12 meses. El uso personal o entre pocos conocidos está exceptuado.
- Límites de una cuenta gratuita: 20.000 lecturas de correo al día y 6 minutos por ejecución. Gmail admite 6.000 unidades por minuto y persona, y abrir un correo completo cuesta 60: unos 100 avisos por minuto. Si se pasa, el script espera y sigue.
- Leer 3 años de historia cabe en el límite diario, pero puede tardar cerca de una hora (es un cálculo, no una medición). Conviene mostrar el avance: si se corta, el cursor sigue donde quedó.
- Fuentes: https://support.google.com/cloud/answer/15549945 , https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification , https://developers.google.com/apps-script/guides/services/quotas , https://developers.google.com/apps-script/guides/web , https://developers.google.com/workspace/gmail/api/reference/quota , https://developers.google.com/apps-script/guides/content

## Falta

- Instalar el script en un Gmail real y recoger avisos desde un Android y un iPhone. Las pruebas usan un Google simulado, y el permiso CORS de Google se conoce por la experiencia de otros, no por su documentación oficial.
- Confirmar `dmarc=pass` en JEP, Diners y Titanium con `preparar`.
- Probar los reportes por correo en un Gmail real: solo se han probado con uno simulado.
- Ver si Google vuelve a pedir el permiso a los 7 días. Una persona lo reporta en un script publicado para cualquiera, sin causa conocida: https://groups.google.com/g/google-apps-script-community/c/As8mYXRvXpE
- Lector de estados de cuenta en PDF.
- Otras entidades, si algún familiar las usa.

## Límites conocidos

- Pichincha no indica la hora en sus transferencias: se unen por fecha, monto y cuentas.
- Si pagas la tarjeta de otra persona, el aviso cuenta como gasto solo si el nombre del beneficiario no es el tuyo.
- Un retiro cuenta como dinero que sale de la cuenta. La app no sabe en qué se gastó ese efectivo.

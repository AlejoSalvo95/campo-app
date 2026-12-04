# AppCampo

Primera versión móvil para gestión ganadera, en español, con React Native, Expo y TypeScript. El proyecto está en `mobile/` y comparte código para iOS y Android.

## Ejecutar

Requiere Node 22.13 o superior compatible con Expo SDK 58. Se incluye Node 22 como dependencia de desarrollo local, sin reemplazar el del sistema.

```powershell
cd mobile
npm ci
npm start
```

Abrir el QR desde Expo Go compatible con SDK 58 en un teléfono en la misma red. En iPhone usar Cámara; en Android, Expo Go. Si Expo Go no soporta esa versión, se necesita una development build compatible. El servidor debe seguir abierto mientras se prueba. Para desarrollo nativo local iOS se necesita macOS; en Windows puede usarse el teléfono con Expo o una compilación remota.

## APK para presentar en Android

El perfil `preview` de `mobile/eas.json` genera un APK instalable que funciona sin Expo Go ni computadora. Identificador Android: `com.alejosalvo95.appcampo`.

Desde PowerShell:

```powershell
cd C:\Users\ale\Documents\ChatGPT\AppCampo\mobile
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

Se necesita una cuenta de Expo. En la primera compilación, aceptar crear/vincular el proyecto de Expo y generar una nueva clave Android si todavía no existe. Conservar la misma clave para las siguientes actualizaciones. Al finalizar, abrir el enlace de descarga desde el teléfono e instalar el APK; Android puede pedir habilitar instalaciones desde ese navegador. No se necesita publicarlo en Google Play para esta prueba.

La app instalada tiene su propia base: los datos cargados en Expo Go no pasan automáticamente. Para trasladar datos reales, exportar un respaldo desde Expo Go y restaurarlo dentro del APK en el mismo modo. Para la presentación, abrir el campo de demostración; los ejemplos se generan allí.

Guía oficial: https://docs.expo.dev/build-reference/apk/

### APK local de presentación (Windows)

Con Java y Android SDK preparados en `.local-build/`, ejecutar desde la raíz:

```powershell
.\mobile\build-apk-local.ps1
```

El resultado se copia a `artifacts/AppCampo-demo.apk` e incluye código y recursos para abrir sin servidor. Compila para teléfonos ARM de 32 y 64 bits. Las herramientas y archivos generados se excluyen de Git. La primera compilación descarga dependencias; las siguientes reutilizan la caché local.

Este APK usa la firma de prueba de Expo, distinta de la firma administrada por Expo Build. Es para demostraciones, no para publicar en tiendas. Para cambiar entre ambas firmas puede ser necesario desinstalar; exportar antes cualquier dato que se quiera conservar. La versión definitiva deberá usar siempre la misma clave privada.

## Incluido

- Inicio con cantidad de animales, potreros/lotes y peso promedio de los últimos registros disponibles (pueden tener fechas distintas).
- Alta de animales: caravana visual, RFID opcional de 15 dígitos, raza, sexo y potrero/lote. Impide identificadores duplicados.
- Búsqueda por caravana visual/electrónica, raza y potrero.
- Ficha con pesajes y ganancia diaria entre los últimos dos registros separados por al menos 24 horas.
- Historial reproductivo de hembras: servicios (monta natural, inseminación o grupo de toros), toro/semen/grupo utilizado, diagnósticos por tacto/ecografía/otro con resultado y concepción estimada opcional, y partos con observaciones.
- Sanidad para ambos sexos: vacunas, tratamientos y observaciones, con fecha histórica, producto, dosis/unidad en texto y fin de retiro opcional. Se carga manualmente; no calcula dosis ni retiros ni certifica aptitud de venta. Los registros se pueden corregir, aparecen en la línea de tiempo y se exportan/restauran con los respaldos. Admite respaldos anteriores sin sanidad.
- Sanidad por lote desde Rodeo: búsqueda y filtro por potrero, selección múltiple que conserva los elegidos al cambiar filtros, revisión de todas las caravanas y carga única de los datos por animal. Valida todos antes de persistir un único estado; si alguno falla no se registra el lote. Cada animal conserva su evento individual y la referencia del lote en el respaldo. Permite corrección individual, pero no edición o eliminación colectiva de una operación guardada.
- Agenda sanitaria en Inicio: al registrar sanidad, individual o por lote, se puede indicar un próximo control/aplicación. La agenda clasifica vencidos, hoy y programados por fecha local; permite abrir la ficha, marcar realizado o reabrir. Marcar realizado solo cierra el recordatorio, no crea otra aplicación. Reprogramar lo vuelve pendiente. Conserva fechas y estados en el respaldo. Actualiza el día al volver a primer plano y cada minuto mientras está activa; no envía notificaciones con la app cerrada.
- Movimientos de potrero individuales desde la ficha y por lote desde Rodeo. Guardan fecha, origen de cada animal, destino y observaciones; actualizan la ubicación en un único guardado. Se registran en orden cronológico y se puede corregir el último de cada animal conservando la cadena. Una ficha con movimientos cambia de potrero a través de este flujo. Se incluyen en la línea de tiempo y en los respaldos, validando secuencia y ubicación actual al restaurar. Son traslados internos, no movimientos oficiales del SNIG.
- Reportes CSV desde Herramientas: rodeo (identificación, familia, potrero actual y último peso con fecha) e historial conjunto de todos los módulos. Se exportan con punto y coma, UTF-8 con BOM, comillas escapadas y protección de textos que podrían interpretarse como fórmulas. Los datos demo se marcan en cada fila y en el nombre del archivo. Al importar en Excel, elegir Texto para las caravanas para conservar ceros iniciales. Son reportes de consulta; la restauración usa el JSON.
- Filtros de reportes: potrero actual (incluyendo sin asignar) en ambos reportes; fechas Desde/Hasta inclusivas y tipo de registro en Historial. Las fechas corresponden al evento, no a los próximos controles o fines de retiro. Muestra cantidad de filas antes de exportar, rechaza rangos inválidos y anota los filtros en columnas de la planilla. El potrero usa la ubicación actual, no reconstruye la ubicación histórica de cada evento.
- Gráficos nativos de peso y ganancia diaria en la ficha. Un punto por fecha, tomando el último pesaje de cada día; ganancia calculada entre fechas distintas con días calendario reales. Muestra seis fechas o toda la evolución y admite valores negativos. En Inicio compara potreros actuales usando el último peso de cada animal, cantidad con peso/total y rango de fechas; no imputa peso cero a animales sin pesaje ni ajusta por edad/categoría. Los gráficos no cambian los registros.
- Pesajes por lote desde Rodeo: seleccionar y revisar animales, elegir fecha común e ingresar un peso distinto para cada caravana. Los valores anteriores se muestran solo como referencia, sin precarga. Todos los pesos deben ser válidos; si alguno falta o la fecha no corresponde, no se guarda nada del lote. Un único guardado persiste la jornada; cada registro tiene referencia de lote, aparece en la historia/gráficos y puede corregirse individualmente conservando dicha referencia. Los respaldos y CSV la incluyen. No hay integración con balanza o lector en vivo.
- Rodeo prioriza búsqueda y listado; combina filtros por sexo y potrero actual (incluyendo sin asignar), muestra cantidad de coincidencias y permite limpiar filtros. Las acciones por lote se agrupan en un panel plegable con pestañas de Pesajes, Sanidad y Movimientos. Conserva la selección al alternar o plegar el panel mientras permanece montada la pantalla. Los filtros del listado no seleccionan automáticamente animales para los trabajos por lote.
- Selección de fechas por calendario nativo en pesajes, reproducción, sanidad, movimientos y filtros CSV. Conserva la entrada manual DD/MM/AAAA; los opcionales se pueden limpiar. Eventos realizados se limitan a hoy en el calendario, concepción al diagnóstico, y controles/retiros permiten futuro. La selección usa componentes de fecha local, sin convertir a UTC. Cancelar el calendario no cambia el campo. Las validaciones de negocio siguen aplicándose al guardar, incluso a fechas escritas manualmente.
- Historia individual con búsqueda sin distinguir tildes, por notas/producto/toro/peso y datos visibles; filtros por módulo y fechas del evento inclusivas. Muestra las veinte coincidencias más recientes y permite ver todas. Rangos inválidos muestran error, no cambian datos. El resumen del último evento reproductivo y los vínculos familiares corresponden al historial completo, fuera de los filtros de la línea de tiempo.
- Partos con caravana de la cría: crean su ficha o vinculan una existente con la madre, nacimiento y padre confirmado opcional. No infiere paternidad desde los servicios. Sin caravana conserva el parto sin crear otra ficha. Los eventos conservan su fecha histórica y se incluyen en el respaldo local.
- Registro y corrección de pesajes con fecha elegida (hoy por defecto), admitiendo coma decimal. La corrección conserva la identidad del registro y recalcula la ganancia.
- Persistencia local SQLite. Una falla al guardar no confirma el registro ni reemplaza el estado anterior.
- Exportación como archivo JSON desde el menú para compartir. Restauración por selector de archivos con validación, vista previa de cantidades y confirmación de reemplazo.
- Recuperación del estado previo a la última restauración. El reemplazo y su copia anterior se guardan en una transacción SQLite; si falla, se revierte. La opción de deshacer persiste al reiniciar, conserva una única copia anterior y al ejecutarla reemplaza también las cargas realizadas después de restaurar.
- Los respaldos de demostración y del rodeo real no se pueden importar en el otro modo. Se aceptan respaldos antiguos v1 sin historial reproductivo y archivos de hasta 10 MB.
- Al cancelar un formulario con modificaciones se ofrece continuar editando o descartar; cerrar la app por completo no guarda automáticamente un borrador.
- Estados vacíos y manejo de errores al abrir la base.

El rodeo real empieza vacío. Desde Inicio se puede abrir un campo de demostración con doce animales ficticios, evolución de pesajes, movimientos, diagnósticos reproductivos y agenda sanitaria, además de un ciclo completo con madre y cría. Si ya se abrió una demostración anterior, el botón «Agregar ejemplos para presentar» incorpora los nueve animales adicionales sin reemplazar los existentes ni duplicar ejemplos. Las fechas de los nuevos ejemplos se calculan al agregarlos para mostrar controles vencidos, de hoy y futuros. Usa `appcampo-demo.db`, separado de `appcampo.db`; la franja DEMOSTRACIÓN permanece visible y permite volver al rodeo real. Los cambios de prueba se conservan solo en la demostración y sus respaldos llevan una marca de demostración.

La ficha incluye una línea de tiempo conjunta de pesajes, servicios, diagnósticos y partos. Cada registro tiene una acción para corregirlo; también se puede editar la ficha del animal. Cambiar la caravana de una cría desde su ficha actualiza el parto vinculado. Corregir padre/fecha/sexo de un parto actualiza la cría relacionada; si se reemplaza la cría por otra se conserva la ficha y los pesajes de la anterior. No se implementó eliminación de registros.

Los formularios ofrecen potreros y toros usados antes. La nueva ficha propone el último potrero registrado y el servicio propone el último toro registrado para esa hembra; ambos se pueden cambiar. Los mensajes de confirmación aparecen solo después de guardar.

## Verificar

```powershell
npm run check
npm test
node_modules/node/bin/node.exe node_modules/expo/bin/cli export --platform all
```

Prueba pendiente en equipos físicos: crear una hembra, registrar un servicio, un diagnóstico con concepción estimada y un parto con caravana de cría; verificar ficha de cría y vínculos familiares. Cerrar y volver a abrir, comprobar persistencia en modo avión y compartir respaldo. Intentar duplicar una caravana o parto y verificar el error. Probar teclado, áreas seguras y tamaños de texto en iPhone y Android. Probar también exportar un archivo, seleccionar ese archivo, comprobar la vista previa y cancelar sin cambios; luego restaurarlo, reiniciar y deshacer. Verificar que un respaldo demo se rechaza en el rodeo real. La exportación del bundle no reemplaza una compilación nativa ni una prueba física.

## Próximos pasos

1. Notificaciones del sistema y prueba en dispositivos físicos.
2. Importación de sesiones Gallagher a partir de un archivo real, con vista previa, validación y control de duplicados.
3. Comparaciones por categoría y reportes gráficos compartibles.
4. Usuarios, establecimientos y sincronización con manejo de conflictos.
5. Validar protocolo y recepción en vivo del TWR-1 en cada sistema.

Bluetooth, SNIG, importación Gallagher y sincronización en nube no están implementados. No se ha publicado en App Store ni Google Play. El nombre AppCampo es provisional; identificadores y firma de publicación se definirán al preparar las tiendas. El respaldo exportado puede contener identificadores del ganado. Desinstalar la app puede eliminar su base local; guardá el archivo exportado fuera de la app para poder restaurarlo después de una reinstalación.

# TRENER | Asistencia escolar con reconocimiento facial

Guion para una presentación de 7 minutos. Dedica unos 40 segundos a cada una de las primeras seis láminas y reserva tres minutos para la demostración. Proyecta únicamente el título, el texto en pantalla y la imagen sugerida. Las notas son para quien presenta.

## 1 · ¿Quién llegó hoy al colegio?

**En pantalla**  
TRENER · Asistencia escolar con reconocimiento facial  
Una vista del ingreso por estudiante, hora y salón.

**Visual** · Logo del colegio y una fotografía del acceso vacío. Evita mostrar rostros del alumnado.

**Para decir** · «Imaginemos que empieza la primera clase. La tutora quiere saber quién llegó a tiempo y a quién todavía debe verificar. Vamos a seguir un ingreso desde la puerta hasta la lista de su salón».

## 2 · El reto de la hora de entrada

**En pantalla**

- Varias personas llegan en pocos minutos.
- La hora de ingreso importa.
- Cada salón necesita una lista actualizada.

**Visual** · Tres iconos grandes de puerta, reloj y salón. Una pregunta al pie, «¿Cómo evitar contar dos veces a quien vuelve a pasar?».

**Para decir** · «Una persona puede volver a pasar frente a la cámara. Para asistencia nos interesa conservar su primer ingreso válido. Y si falta una marca, necesitamos poder revisar qué ocurrió antes de declarar una ausencia».

## 3 · Del reconocimiento a la asistencia

**En pantalla**  
Ingreso por el acceso autorizado → Identificación → Registro en el salón

**Visual** · Tres pasos unidos por flechas. Al final, una tarjeta ilustrativa con «Estudiante 003 · 5.º C · 07:58 · Puntual».

**Para decir** · «Antes de la jornada vinculamos una sola vez el perfil autorizado con su ficha escolar. Cuando entra, el sistema comprueba esa relación y su matrícula. Así podemos distinguir a dos personas que se llaman igual. La cámara se instala en un paso exclusivo de entrada».

## 4 · Lo que ve el equipo de portería

**En pantalla**  
¿Quién llegó? ¿A qué salón pertenece? ¿A qué hora ingresó?

**Visual** · Captura recortada de **Ingreso de hoy** con una fila y los contadores. Resalta hora, estado y origen de la marca. Oculta datos de terceros.

**Para decir** · «Con un horario de ejemplo de las ocho y cinco minutos de tolerancia, un ingreso a las 08:04 es puntual y uno a las 08:06 es tardanza. Si vuelve a pasar, se mantiene la primera hora. También podemos distinguir un registro manual de uno automático».

## 5 · Una vista para cada salón

**En pantalla**  
Puntuales · Tardanzas · Sin marca

**Visual** · Dos recortes de la misma jornada, primero el resumen general y luego **Asistencia** filtrada por 5.º C. Usa cifras del mismo momento. Evita ejemplos inventados sobre capturas reales.

**Para decir** · «En portería seguimos los ingresos. En el salón podemos filtrar la lista y concentrarnos en quienes todavía no tienen registro. Sin marca significa que falta verificar el ingreso. El estudiante podría haber entrado por otro acceso».

## 6 · ¿Qué pasa si hay dudas?

**En pantalla**

| Automático | Con confirmación |
|---|---|
| Perfil vinculado y verificado en una entrada controlada | El operador verifica el ingreso antes de guardarlo |

**Visual** · El selector de modo y un ejemplo anonimizado de un aviso pendiente de revisión.

**Para decir** · «Si la escena es ambigua o falta un vínculo, no asignamos asistencia por el nombre. En una puerta que también funciona como salida usamos confirmación. Hoy demostraremos el flujo con adultos autorizados. Una implantación escolar requiere definir autorizaciones, acceso a los datos, conservación y una alternativa de registro».

## 7 · Demostración en vivo | Una persona, una marca

**En pantalla**  
Un ingreso. Una hora. Una sola marca.  
¿Qué pasará si vuelve a cruzar?

**Visual** · Deja esta lámina como cierre y cambia a [Ingreso de hoy](http://127.0.0.1:5173/ingreso-hoy). No proyectes la administración de Protect.

**Recorrido en directo**

1. Muestra la fecha, el modo y el contador inicial. Elige a un participante autorizado vinculado que figure **Sin marca**. Reserva a alguien distinto de quien hizo la prueba técnica.
2. Pídele que entre solo. Espera la actualización. Señala su ficha, grado, sección, hora, puntualidad y origen **Automático**. El total de ingresos debe aumentar en uno.
3. Pídele que vuelva a entrar. Comprueba que hubo otra detección y muestra que se conservan la hora y el total. Si no hubo una segunda detección, no anuncies la prueba de duplicado como superada.
4. Filtra el salón en **Asistencia** y enseña la misma marca. Recarga para mostrar que se conserva.

**Cierre oral** · «Acabamos de seguir un ingreso desde la puerta hasta el salón. ¿En qué acceso de su colegio tendría más sentido probar esta rutina?».

---

### Preparación del presentador · Fuera de las diapositivas

- Sigue el [manual de traslado](DEMO_FUERA_DE_SEDE.md). Prepara el zoom del navegador y silencia las notificaciones. Usa únicamente participantes que aceptaron aparecer en la presentación.
- Prueba con una persona antes de recibir al cliente. Si arrancaste con siete sin marca y ya entró una, presenta las seis restantes. Conserva las marcas previas.
- Ten una captura anonimizada de un ensayo anterior como respaldo. Si falla la conexión, identifícala como tal y muestra el flujo con confirmación si procede. Evita prometer tiempos de respuesta, precisión o ahorros que aún no se han medido.

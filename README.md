# Revisor APA

**Versión 0.2.0** · Suelta tu Word y revisa las citas y el formato APA 7 antes de entregar.

Una app web que lee tu `.docx` **en el mismo navegador**: el archivo no se sube a ninguna parte y no necesita cuenta,
token ni repo de datos. Funciona en el PC y en el celular, y sin internet una vez abierta.

## Qué revisa

- **Citas ↔ referencias:** cada cita del texto tiene su referencia y cada referencia está citada. Avisa si el autor está
  pero con otro año, o con otra letra (2020a/2020b). Entiende siglas definidas en la primera cita
  («Organización Mundial de la Salud [OMS], 2020» y después «OMS, 2020») y las citas secundarias («como se citó en»).
- **Cómo se cita:** «et al.» desde la primera cita con tres autores o más (y que no se use con uno o dos), «et al.» bien
  escrito, «y» en las citas narrativas, la coma antes del año, el orden alfabético dentro de un paréntesis, «p.» y «pp.»,
  citas textuales sin página y citas de 40 palabras o más que van en bloque.
- **La lista de referencias:** orden alfabético, sangría francesa, iniciales con punto (no nombres completos), «et al.»
  dentro de la lista, DOI como enlace `https://doi.org/…`, «Recuperado de», cursiva de la revista y el volumen (o del
  título del libro), títulos en tipo oración, páginas con raya corta, mismos autores y año sin letra, y referencias repetidas.
- **Tablas y figuras:** numeración seguida y sin repetir, que cada una se mencione en el texto, «Tabla 2» con mayúscula,
  etiqueta en negrita con el título en cursiva en la línea siguiente, y tablas o imágenes sin etiqueta.
- **Títulos:** niveles sin saltos (de 1 a 3 sin pasar por 2) y «Referencias» centrado y en negrita.

Lee las citas escritas a mano y también las que insertan Zotero o Mendeley (lee lo que se ve, no el código del campo).
Las notas al pie también cuentan. Con texto pegado revisa las citas y la lista, pero no cursivas ni sangrías.

## Cómo se usa

1. Abre la app y suelta el `.docx` en la tarjeta grande (o tócala para elegirlo).
2. **Avisos:** lo que hay que corregir, lo que conviene revisar y algunas ideas. *Ver* te lleva al párrafo.
3. **Citas y referencias:** cada referencia con cuántas veces la citas, y las citas que no encuentro.
4. **Documento:** tu texto con las citas marcadas en verde (bien) o en rojo (sin referencia). Toca una para el detalle.
5. **Copiar informe** o **Descargar informe** te da la lista en texto, para pegarla en Notas o mandársela a alguien.

Ajustes: estilo (los seis de tus apps, Sobrio incluido, compartido con ellas), tono de Sobrio, movimiento
(según el sistema, completo, suave o apagado), modo claro, oscuro o negro, e idioma del trabajo
(cambia «y»/«and» y «s.f.»/«n.d.»). La lista de revisiones recientes guarda solo el nombre del archivo y las cifras.

## Publicarla (una sola vez)

1. Crea el repo **público** `revisor-app` en GitHub (sin README).
2. Sube estos archivos: desde el PC con `git push`, o en GitHub → *Add file → Upload files* arrastrando todo el contenido
   de la carpeta (no la carpeta misma).
3. *Settings → Pages* → *Deploy from a branch* → rama `main`, carpeta `/ (root)`.
4. Queda en `https://airktcher27.github.io/revisor-app/`. En el celular, ábrela e instálala desde el menú del navegador.
5. Opcional: en Inicio, agrega un acceso directo con la dirección `../revisor-app/`.

No hay repo de datos ni secretos: la app no guarda tus trabajos.

## Cómo funciona por dentro

- `js/docx.js` abre el `.docx` (es un `.zip`) con `DecompressionStream` y lee `document.xml`, `styles.xml` y las notas
  al pie con un lector de XML propio: texto visible, cursivas, negritas, sangría francesa, títulos, tablas e imágenes.
  Ignora el texto borrado con control de cambios y las instrucciones de los campos.
- `js/apa.js` hace toda la revisión, sin tocar la página. Se prueba con `npm run probar` (Node 20 o más nuevo).
- `js/app.js` es la pantalla. Los estilos vienen de `css/temas.css`, `css/estilos.css` y `css/gatitos.css`
  (los mismos de Tesis y Biblioteca) más `css/revisor.css`.
- Sobrio y el movimiento vienen de la base común `diseno-apps` (`css/temas.css`, `css/fuentes-sobrio.css`,
  `css/movimiento.css`, `js/apariencia.js`, `js/movimiento.js`, `fuentes/`). No se editan aquí: se cambian allá y se
  copian con `python3 herramientas/copiar.py ../revisor-app`.
- `pruebas/crear_muestra.py` arma un Word con errores a propósito (necesita `python-docx`).

## Límites conocidos

- Es una revisión automática: avisa de lo probable, y alguna vez se equivoca (por ejemplo, «en Bogotá (2019)» sale como
  «¿Es una cita?»). Lo que marca como *Para corregir* casi siempre es real; *Para revisar* pide una mirada tuya.
- No lee `.doc` viejos, PDF ni Google Docs directamente (descárgalo como `.docx`).
- No revisa la portada, márgenes, interlineado ni el formato de cada tipo de fuente uno por uno.

// Revisor APA · pantalla: soltar el Word, mostrar avisos, citas ↔ referencias y el documento marcado.
import { leerDocx, desdeTexto } from "./docx.js";
import { analizar, informeTexto, VERSION_REVISOR } from "./apa.js";

const VERSION = VERSION_REVISOR;
const $ = (s, r = document) => r.querySelector(s);
const escapar = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- apariencia (sistema "Apps de Mateo") ----------
const ESTILOS = [
  { id: "sereno", nombre: "Sereno", muestra: ["#f2ede3", "#33452f", "#dce3d0", "#fbf8f2"], letra: "Fraunces, Georgia, serif", peso: 400,
    fuentes: "family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Manrope:wght@400;500;600;700" },
  { id: "daylight", nombre: "Daylight", muestra: ["#f7f5f0", "#7c84d6", "#f7de7e", "#1d2252"], letra: "Outfit, system-ui, sans-serif", peso: 500,
    fuentes: "family=Outfit:wght@300;400;500;600" },
  { id: "panel", nombre: "Panel", muestra: ["#161714", "#ee6b2f", "#d6d9c2", "#2e2f29"], letra: "'Space Grotesk', system-ui, sans-serif", peso: 600,
    fuentes: "family=Space+Grotesk:wght@400;500;600;700&family=DotGothic16" },
  { id: "gatitos", nombre: "Gatitos", muestra: ["#fbf7f0", "#1e1b33", "#f9c393", "#ffffff"], letra: "Fredoka, Nunito, sans-serif", peso: 600,
    fuentes: "family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800" },
  { id: "tinta", nombre: "Tinta", muestra: ["#ffffff", "#111111", "#e4e3de", "#111111"], letra: "Montserrat, Nunito, sans-serif", peso: 800,
    fuentes: "family=Montserrat:wght@500;600;700;800&family=Nunito:wght@400;600;700;800" },
];
// Sobrio viene de la base común (js/apariencia.js); su letra va dentro de la app, sin Google Fonts.
if (window.Apariencia?.ESTILO_SOBRIO) ESTILOS.push(window.Apariencia.ESTILO_SOBRIO);
const Mov = () => window.Movimiento;
// Cambio de estilo o modo con el círculo de la base (efecto 11), o directo si no está.
const conCirculo = (evento, cambio) => (Mov()?.cambiarTema ? Mov().cambiarTema(evento, cambio) : cambio());
const CHECK = (clase) => `<svg class="${clase}" viewBox="0 0 24 24" aria-hidden="true"><path class="mv-trazo" pathLength="1" d="M4 12.5 9 17.5 20 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const leer = (k, def) => { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const preferencias = () => ({ tema: "auto", idioma: "auto", ...leer("revisor:preferencias", {}) });
function estiloActual() {
  try { const e = localStorage.getItem("apps:estilo"); if (ESTILOS.some((x) => x.id === e)) return e; } catch {}
  return "sereno";
}
function aplicarApariencia() {
  const estilo = ESTILOS.find((x) => x.id === estiloActual());
  const { tema } = preferencias();
  const modo = tema !== "auto" ? tema : matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "oscuro";
  const raiz = document.documentElement;
  raiz.dataset.estilo = estilo.id;
  raiz.dataset.modo = modo;
  raiz.dataset.tema = modo === "claro" ? "claro" : "oscuro";
  const enlace = $("#fuentes-estilo");
  if (estilo.fuentes) {
    const href = `https://fonts.googleapis.com/css2?${estilo.fuentes}&display=swap`;
    if (enlace.href !== href) enlace.href = href;
  } else enlace.removeAttribute("href");
  const fondo = getComputedStyle(raiz).getPropertyValue("--bg").trim() || "#1a1d18";
  $('meta[name="theme-color"]').setAttribute("content", fondo);
  guardar("revisor:apariencia", { tema, estilo: estilo.id, fondo });
}
matchMedia("(prefers-color-scheme: light)").addEventListener("change", aplicarApariencia);
$("#deco-panel").innerHTML = Array.from({ length: 21 }, (_, i) => `<circle cx="${70 + (i % 7) * 22}" cy="${22 + Math.floor(i / 7) * 20}" r="3"/>`).join("");

// ---------- estado ----------
const estado = { doc: null, inf: null, nombre: "", filtro: "todo" };

function toast(texto, { check = false } = {}) {
  const t = $("#toast");
  t.classList.remove("mv-sale");
  t.innerHTML = (check ? CHECK("check-aviso") : "") + escapar(texto);
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (Mov()?.ocultar ? Mov().ocultar(t) : (t.hidden = true)), 2600);
}

// ---------- cargar ----------
async function revisarArchivo(archivo) {
  if (!archivo) return;
  $("#error-carga").hidden = true;
  if (/\.doc$/i.test(archivo.name)) return mostrarError("Ese es un .doc viejo. En Word: Archivo → Guardar como → Documento de Word (.docx), y suéltalo de nuevo.");
  if (/\.(pdf|odt|pages|txt|rtf)$/i.test(archivo.name)) return mostrarError("Por ahora leo solo Word (.docx). Si es texto, usa «o pegar el texto».");
  $("#cargando").hidden = false;
  try {
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const doc = await leerDocx(bytes);
    mostrar(doc, archivo.name);
  } catch (e) {
    console.error(e);
    mostrarError(e.code ? e.message : "No pude leer ese archivo. ¿Está abierto en Word o protegido con contraseña? Prueba guardándolo de nuevo como .docx.");
  } finally {
    $("#cargando").hidden = true;
  }
}
function mostrarError(texto) {
  $("#error-carga").hidden = false;
  $("#error-carga p").textContent = texto;
}
function revisarTexto(texto) {
  if (!texto.trim()) return;
  mostrar(desdeTexto(texto), "Texto pegado");
}

function mostrar(doc, nombre) {
  estado.doc = doc;
  estado.nombre = nombre;
  estado.filtro = "todo";
  recalcular();
  guardarReciente();
  irA("avisos").then(() => window.scrollTo(0, 0));
}
function recalcular() {
  estado.inf = analizar(estado.doc, { idioma: preferencias().idioma });
  pintarResultado();
}

// ---------- recientes (solo nombre y cifras) ----------
function guardarReciente() {
  const c = estado.inf.cifras;
  const lista = leer("revisor:recientes", []).filter((r) => r.nombre !== estado.nombre || Date.now() - r.fecha > 864e5);
  lista.unshift({ nombre: estado.nombre, fecha: Date.now(), errores: c.errores, revisar: c.revisar, citas: c.citas, referencias: c.referencias });
  guardar("revisor:recientes", lista.slice(0, 12));
}
function pintarRecientes() {
  const lista = leer("revisor:recientes", []);
  if (!lista.length) { $("#recientes").innerHTML = ""; return; }
  const fecha = (t) => new Date(t).toLocaleDateString("es-CO", { day: "numeric", month: "short" }) + " · " + new Date(t).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  $("#recientes").innerHTML = `<h2 class="titulo-seccion">Revisiones recientes</h2><div class="lista-recientes">${lista.slice(0, 6).map((r) => `
    <div class="reciente mv-aparece"><span class="nombre">${escapar(r.nombre)}</span>
      ${r.errores ? `<span class="malas">${r.errores} para corregir</span>` : `<span class="bien">sin errores</span>`}
      <small>${r.citas} citas · ${r.referencias} ref. · ${fecha(r.fecha)}</small></div>`).join("")}</div>
    <p class="ayuda-chica">Para volver a ver una, suelta el Word otra vez: no guardo el texto.</p>`;
}

// ---------- resultado ----------
const NOMBRES_TIPO = { error: "Para corregir", aviso: "Para revisar", idea: "Ideas" };
const CATEGORIAS = [["todo", "Todo"], ["citas", "Citas"], ["referencias", "Referencias"], ["tablas", "Tablas y figuras"], ["titulos", "Títulos"]];
const NOMBRE_CAT = { citas: "Cita", referencias: "Referencia", tablas: "Tablas y figuras", titulos: "Títulos" };

function pintarResultado() {
  const { inf, doc } = estado;
  const c = inf.cifras;
  $("#titulo-archivo").textContent = estado.nombre.replace(/\.docx$/i, "");
  $("#resumen-archivo").textContent = `${c.palabras.toLocaleString("es-CO")} palabras · ${c.tablas} ${c.tablas === 1 ? "tabla" : "tablas"} · ${c.figuras} ${c.figuras === 1 ? "figura" : "figuras"} · en ${inf.idioma === "en" ? "inglés" : "español"}`;
  $("#cifras").innerHTML = `
    <div class="pulsable mv-vivo" data-ir="citas"><b>${c.citas}</b><span>citas en el texto${c.sinRef ? ` · <b class="riesgo" style="font-size:inherit">${c.sinRef} sin referencia</b>` : ""}</span></div>
    <div class="pulsable mv-vivo" data-ir="citas"><b>${c.referencias}</b><span>referencias${c.sinCitar ? ` · <b class="riesgo" style="font-size:inherit">${c.sinCitar} sin citar</b>` : ""}</span></div>
    <div class="pulsable mv-vivo" data-filtro-tipo="error"><b class="${c.errores ? "riesgo" : "bien"}">${c.errores}</b><span>para corregir</span></div>
    <div class="pulsable mv-vivo" data-filtro-tipo="aviso"><b class="${c.revisar ? "cuidado" : "bien"}">${c.revisar}</b><span>para revisar</span></div>`;
  $("#aviso-pegado").hidden = !doc.pegado;
  pintarAvisos();
  pintarCitas();
  pintarDocumento();
}

function pintarAvisos() {
  const { inf } = estado;
  const cuenta = (cat) => (cat === "todo" ? inf.avisos.length : inf.avisos.filter((a) => a.categoria === cat).length);
  $("#filtros").innerHTML = CATEGORIAS.filter(([k]) => k === "todo" || cuenta(k)).map(([k, n]) =>
    `<button type="button" class="chip mv-presiona" data-filtro="${k}" aria-pressed="${estado.filtro === k}">${n} <span class="contador">${cuenta(k)}</span></button>`).join("");
  const lista = inf.avisos.filter((a) => estado.filtro === "todo" || a.categoria === estado.filtro);
  if (!inf.avisos.length) {
    $("#lista-avisos").innerHTML = `<div class="todo-bien mv-aparece"><b>${CHECK("check-ok")}Todo en orden</b><p>Cada cita tiene su referencia y no encontré problemas de formato. Aun así, dale una última leída: hay cosas de APA que solo se ven a ojo, como las citas de comunicaciones personales.</p></div>`;
    return;
  }
  $("#lista-avisos").innerHTML = ["error", "aviso", "idea"].map((t) => {
    const l = lista.filter((a) => a.tipo === t);
    if (!l.length) return "";
    return `<div class="grupo-avisos" id="grupo-${t}"><h2 class="titulo-seccion">${NOMBRES_TIPO[t]} <span class="contador">${l.length}</span></h2>
      <div class="lista-avisos">${l.map((a) => {
        const i = inf.avisos.indexOf(a);
        return `<div class="aviso-revision mv-aparece" data-tipo="${t}">
          <div><span class="categoria">${NOMBRE_CAT[a.categoria] || ""}</span><p>${escapar(a.texto)}</p>${a.detalle ? `<small>${escapar(a.detalle)}</small>` : ""}</div>
          ${a.parrafo !== null && a.parrafo !== undefined ? `<button type="button" class="boton chico mv-presiona" data-ver-aviso="${i}">Ver</button>` : ""}
        </div>`;
      }).join("")}</div></div>`;
  }).join("");
}

function pintarCitas() {
  const { inf } = estado;
  const sueltas = inf.citas.filter((c) => !["ok", "original"].includes(c.estado));
  const filas = inf.referencias.map((r) => {
    const avisosRef = inf.avisos.filter((a) => a.categoria === "referencias" && a.parrafo === r.parrafo).length;
    const clase = !r.anio || !r.citas ? "mal" : avisosRef ? "cuidado" : "";
    return `<tr data-ref="${r.id}"><td><span class="marca-estado ${clase}"></span></td><td><div class="ref-texto">${escapar(r.texto)}</div></td>
      <td class="num ${r.citas ? "" : "cero"}">${r.citas ? `${r.citas} ${r.citas === 1 ? "cita" : "citas"}` : "sin citar"}</td></tr>`;
  }).join("");
  $("#panel-citas").innerHTML = `
    ${sueltas.length ? `<h2 class="titulo-seccion">Citas que no encuentro en la lista <span class="contador">${sueltas.length}</span></h2>
      <div class="lista-sueltas">${sueltas.map((c) => `<button type="button" class="cita-suelta mv-presiona" data-cita="${c.id}">${escapar(c.bruto.length > 60 ? c.bruto.slice(0, 60) + "…" : c.bruto)}</button>`).join("")}</div>` : ""}
    <h2 class="titulo-seccion">Lista de referencias <span class="contador">${inf.referencias.length}</span></h2>
    ${inf.referencias.length ? `<div class="tabla-caja"><table class="tabla-refs"><thead><tr><th></th><th>Referencia</th><th>En el texto</th></tr></thead><tbody>${filas}</tbody></table></div>`
      : `<p class="vacio">No encontré la lista de referencias. Revisa que tenga un título «Referencias» y debajo las entradas con el año entre paréntesis.</p>`}
    <p class="ayuda-chica">Toca una referencia para ver dónde la citas y qué le revisé.</p>`;
}

// Marca las citas dentro del texto de un párrafo.
function textoConCitas(texto, citas, marcas = []) {
  const trozos = [];
  const tramos = [
    ...citas.map((c) => ({ ini: c.ini, fin: c.fin, html: (t) => `<span class="cita ${c.estado === "dudosa" ? "cuidado" : c.estado === "ok" || c.estado === "original" ? (estado.inf.avisos.some((a) => a.categoria === "citas" && a.parrafo === c.parrafo && a.ini === c.ini) ? "cuidado" : "") : "mal"}" data-cita="${c.id}">${t}</span>` })),
    ...marcas.map((m) => ({ ini: m.ini, fin: m.fin, html: (t) => `<span class="marca-texto">${t}</span>` })),
  ].filter((x) => x.ini !== null && x.fin > x.ini).sort((a, b) => a.ini - b.ini || b.fin - a.fin);
  let pos = 0;
  for (const t of tramos) {
    if (t.ini < pos) continue; // se solapan: deja el primero
    trozos.push(escapar(texto.slice(pos, t.ini)));
    trozos.push(t.html(escapar(texto.slice(t.ini, t.fin))));
    pos = t.fin;
  }
  trozos.push(escapar(texto.slice(pos)));
  return trozos.join("");
}

function pintarDocumento() {
  const { inf, doc } = estado;
  const enRefs = new Map(inf.referencias.map((r) => [r.parrafo, r]));
  const marcasPorParrafo = new Map();
  for (const a of inf.avisos) if (a.categoria !== "citas" && a.parrafo !== null && a.ini !== null) {
    if (!marcasPorParrafo.has(a.parrafo)) marcasPorParrafo.set(a.parrafo, []);
    marcasPorParrafo.get(a.parrafo).push(a);
  }
  const html = doc.parrafos.map((p, i) => {
    const t = p.texto;
    if (!t.trim()) return p.enTabla ? "" : `<p class="vacio-doc" data-p="${i}"></p>`;
    const ref = enRefs.get(i);
    const clases = [];
    if (ref) {
      clases.push("ref");
      if (!ref.citas) clases.push("sin-citar");
      else if (inf.avisos.some((a) => a.categoria === "referencias" && a.parrafo === i)) clases.push("con-avisos");
    } else if (p.nivel) clases.push("titulo", `n${p.nivel}`);
    else if (p.enTabla) clases.push("en-tabla");
    else if (p.centrado || (inf.rango && i === inf.rango.titulo)) clases.push("centrado");
    else clases.push("cuerpo");
    const citas = ref ? [] : inf.citas.filter((c) => c.zona !== "nota" && c.parrafo === i);
    const contenido = ref ? `<span data-ref="${ref.id}" style="cursor:pointer">${escapar(t)}</span>` : textoConCitas(t, citas, marcasPorParrafo.get(i) || []);
    const negrita = p.negrita && !ref ? " style=\"font-weight:700\"" : "";
    return `<p class="${clases.join(" ")}" data-p="${i}"${negrita}>${contenido}</p>`;
  }).join("");
  const notas = (doc.notas || []).filter((p) => p.texto.trim());
  const htmlNotas = notas.length ? `<div class="separador-notas">Notas al pie</div>${doc.notas.map((p, j) => p.texto.trim() ? `<p class="en-tabla">${textoConCitas(p.texto, inf.citas.filter((c) => c.zona === "nota" && c.notaIndice === j))}</p>` : "").join("")}` : "";
  $("#documento").innerHTML = html + htmlNotas;
}

// ---------- detalle ----------
function abrirDetalleCita(id) {
  const { inf, doc } = estado;
  const c = inf.citas.find((x) => x.id === id);
  if (!c) return;
  const ref = c.refId ? inf.referencias.find((r) => r.id === c.refId) : null;
  const suyos = inf.avisos.filter((a) => a.categoria === "citas" && (c.zona === "nota" ? a.zona === "nota" && a.ini === c.ini : a.parrafo === c.parrafo && a.ini === c.ini));
  const estadoTexto = { original: "Es la fuente original de una cita secundaria: no va en la lista.", dudosa: "Puede que no sea una cita (un lugar o una fecha).", ok: "Tiene su referencia.", "sin-ref": "No encontré su referencia en la lista.", anio: "Encontré al autor, pero con otro año.", letra: "Encontré al autor y el año, pero con otra letra." }[c.estado];
  $("#detalle-cuerpo").innerHTML = `<h2>${escapar(c.bruto)}</h2>
    <p><span class="marca-estado ${c.estado === "ok" ? "" : "mal"}"></span>${escapar(estadoTexto)} <span class="sutil">${c.tipo === "narrativa" ? "Cita narrativa" : "Cita entre paréntesis"}${c.localizador ? ` · ${escapar(c.localizador)}` : ""}.</span></p>
    ${ref ? `<h3 class="subtitulo">En la lista</h3><div class="detalle-ref">${escapar(ref.texto)}</div>` : ""}
    ${suyos.length ? `<h3 class="subtitulo">Para mirar</h3><ul class="detalle-lista">${suyos.map((a) => `<li>${escapar(a.texto)}</li>`).join("")}</ul>` : ""}
    ${c.zona !== "nota" ? `<p class="ayuda-chica">${escapar((doc.parrafos[c.parrafo]?.texto || "").slice(Math.max(0, c.ini - 120), c.fin + 120))}</p>` : ""}`;
  $("#dialogo-detalle").showModal();
}
function abrirDetalleRef(id) {
  const { inf } = estado;
  const r = inf.referencias.find((x) => x.id === id);
  if (!r) return;
  const citas = inf.citas.filter((c) => c.refId === r.id);
  const suyos = inf.avisos.filter((a) => a.categoria === "referencias" && a.parrafo === r.parrafo);
  const TIPOS = { articulo: "artículo de revista", libro: "libro", capitulo: "capítulo de libro", tesis: "tesis", web: "página web", otro: "otro tipo" };
  const y = inf.idioma === "en" ? "and" : "y";
  const comoCita = r.grupo || r.autores.length === 1 ? r.autores[0] : r.autores.length === 2 ? `${r.autores[0]} ${y} ${r.autores[1]}` : `${r.autores[0]} et al.`;
  $("#detalle-cuerpo").innerHTML = `<h2>${escapar(comoCita)} (${escapar(r.anioBruto || "sin año")})</h2>
    <div class="detalle-ref">${escapar(r.texto)}</div>
    <p class="ayuda-chica">La leí como ${TIPOS[r.tipo]}${r.grupo ? ", de un autor corporativo" : `, con ${r.autores.length} ${r.autores.length === 1 ? "autor" : "autores"}`}.</p>
    <h3 class="subtitulo">Citas en el texto</h3>
    ${citas.length ? `<ul class="detalle-lista">${citas.map((c) => `<li>${escapar(c.bruto)}${c.zona === "nota" ? " <span class=\"sutil\">(nota al pie)</span>" : ""}</li>`).join("")}</ul>` : `<p class="vacio">Ninguna: si no la citas, va fuera de la lista.</p>`}
    ${suyos.length ? `<h3 class="subtitulo">Para mirar</h3><ul class="detalle-lista">${suyos.map((a) => `<li>${escapar(a.texto)}</li>`).join("")}</ul>` : ""}`;
  $("#dialogo-detalle").showModal();
}
function verEnDocumento(parrafo) {
  irA("documento").then(() => requestAnimationFrame(() => {
    const el = $(`#documento [data-p="${parrafo}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("foco");
    void el.offsetWidth;
    el.classList.add("foco");
  }));
}

// ---------- vistas ----------
const VISTAS = ["avisos", "citas", "documento"];
function pintarVista() {
  const h = location.hash.slice(1);
  const hay = !!estado.inf;
  const vista = hay && VISTAS.includes(h) ? h : null;
  $("#vista-inicio").classList.toggle("oculto", !!vista);
  $("#vista-resultado").classList.toggle("oculto", !vista);
  $("#pestanas").hidden = !vista;
  $("#barra-inferior").hidden = !vista;
  $("#boton-otro").hidden = !vista;
  for (const v of VISTAS) $(`#panel-${v}`).classList.toggle("oculto", v !== vista);
  for (const a of document.querySelectorAll("[data-vista]")) {
    if (a.dataset.vista === vista) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  if (!vista) pintarRecientes();
  if (!vista && vistaAnterior !== null) Mov()?.entrada?.($("#vista-inicio"));
  vistaAnterior = vista;
}
// Cambio de vista con la transición de la base (efecto 4): hacia la derecha al avanzar, a la izquierda al volver.
let vistaAnterior = null;
function cambiarVista() {
  const h = location.hash.slice(1);
  const nueva = estado.inf && VISTAS.includes(h) ? h : null;
  if (nueva === vistaAnterior || !Mov()?.transicion) { pintarVista(); return Promise.resolve(); }
  const orden = (v) => (v === null ? -1 : VISTAS.indexOf(v));
  return Mov().transicion(() => pintarVista(), { direccion: orden(nueva) < orden(vistaAnterior) ? "atras" : "adelante" }).catch(() => {});
}
// Ir a una vista desde la app: deja la entrada en el historial (el botón Atrás sigue funcionando)
// y avisa cuándo ya se ve, para poder bajar hasta un párrafo.
function irA(vista) {
  if (location.hash.slice(1) !== vista) history.pushState(null, "", vista ? "#" + vista : location.pathname);
  return cambiarVista();
}
window.addEventListener("hashchange", cambiarVista);

// ---------- eventos ----------
const zona = $("#zona-soltar");
zona.addEventListener("click", (e) => {
  if (e.target.closest("#boton-pegar")) return;
  $("#archivo").click();
});
zona.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === zona) { e.preventDefault(); $("#archivo").click(); } });
$("#archivo").addEventListener("change", (e) => { revisarArchivo(e.target.files[0]); e.target.value = ""; });
for (const ev of ["dragenter", "dragover"]) document.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add("encima"); });
for (const ev of ["dragleave", "dragend"]) document.addEventListener(ev, (e) => { if (!e.relatedTarget) zona.classList.remove("encima"); });
document.addEventListener("drop", (e) => {
  e.preventDefault();
  zona.classList.remove("encima");
  const f = e.dataTransfer?.files?.[0];
  if (f) revisarArchivo(f);
});
$("#boton-pegar").addEventListener("click", (e) => { e.stopPropagation(); $("#dialogo-pegar").showModal(); $("#texto-pegado").focus(); });
$("#dialogo-pegar").addEventListener("close", () => {
  if ($("#dialogo-pegar").returnValue === "revisar") revisarTexto($("#texto-pegado").value);
});
$("#boton-otro").addEventListener("click", () => { irA(""); });

$("#vista-resultado").addEventListener("click", (e) => {
  const f = e.target.closest("[data-filtro]");
  if (f) { estado.filtro = f.dataset.filtro; pintarAvisos(); return; }
  const ft = e.target.closest("[data-filtro-tipo]");
  if (ft) { estado.filtro = "todo"; pintarAvisos(); irA("avisos").then(() => requestAnimationFrame(() => $(`#grupo-${ft.dataset.filtroTipo}`)?.scrollIntoView({ behavior: "smooth" }))); return; }
  const ir = e.target.closest("[data-ir]");
  if (ir) { irA(ir.dataset.ir); return; }
  const va = e.target.closest("[data-ver-aviso]");
  if (va) { verEnDocumento(estado.inf.avisos[Number(va.dataset.verAviso)].parrafo); return; }
  const ci = e.target.closest("[data-cita]");
  if (ci) { abrirDetalleCita(ci.dataset.cita); return; }
  const re = e.target.closest("[data-ref]");
  if (re) { abrirDetalleRef(re.dataset.ref); return; }
});
$("#boton-copiar").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(informeTexto(estado.inf, estado.nombre)); toast("Informe copiado", { check: true }); }
  catch { toast("No pude copiar; usa «Descargar informe»"); }
});
$("#boton-descargar").addEventListener("click", () => {
  const blob = new Blob([informeTexto(estado.inf, estado.nombre)], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Revisión APA - ${estado.nombre.replace(/\.docx$/i, "") || "texto"}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// Ajustes
function pintarAjustes() {
  const p = preferencias();
  $("#opciones-estilo").innerHTML = ESTILOS.map((x) => `<button type="button" class="estilo-opcion" data-estilo="${x.id}" aria-pressed="${x.id === estiloActual()}">
    <span class="mini" style="background:${x.muestra[0]}" aria-hidden="true"><i style="background:${x.muestra[1]}"></i><i style="background:${x.muestra[2]}"></i><i style="background:${x.muestra[3]}"></i></span>
    <span class="nombre-estilo" style="font-family:${x.letra};font-weight:${x.peso}">${x.nombre}</span></button>`).join("");
  for (const b of $("#opciones-tema").children) b.setAttribute("aria-pressed", String(b.dataset.tema === p.tema));
  for (const b of $("#opciones-idioma").children) b.setAttribute("aria-pressed", String(b.dataset.idioma === p.idioma));
  $("#seccion-tono").hidden = estiloActual() !== "sobrio";
  if (window.Apariencia) {
    Apariencia.pintarTonos($("#opciones-tono"));
    Apariencia.pintarMovimiento($("#opciones-movimiento"));
  } else $("#opciones-movimiento").closest(".ajustes-seccion").hidden = true;
}
$("#boton-ajustes").addEventListener("click", () => { pintarAjustes(); $("#dialogo-ajustes").showModal(); });
$("#opciones-estilo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-estilo]");
  if (!b) return;
  try { localStorage.setItem("apps:estilo", b.dataset.estilo); } catch {}
  conCirculo(e, () => { aplicarApariencia(); pintarAjustes(); });
});
$("#opciones-tema").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tema]");
  if (!b) return;
  guardar("revisor:preferencias", { ...preferencias(), tema: b.dataset.tema });
  conCirculo(e, () => { aplicarApariencia(); pintarAjustes(); });
});
$("#opciones-idioma").addEventListener("click", (e) => {
  const b = e.target.closest("[data-idioma]");
  if (!b) return;
  guardar("revisor:preferencias", { ...preferencias(), idioma: b.dataset.idioma });
  pintarAjustes();
  if (estado.doc) recalcular();
});
$("#boton-borrar-recientes").addEventListener("click", () => { guardar("revisor:recientes", []); pintarRecientes(); toast("Lista borrada"); });
$("#version").textContent = VERSION;

// Tono o movimiento cambiados (aquí o en otra app): el color de la barra del celular sigue al tono.
document.addEventListener("apariencia:cambio", () => aplicarApariencia());
// El estilo puede cambiar en otra app abierta en otra pestaña.
window.addEventListener("storage", (e) => { if (e.key === "apps:estilo") aplicarApariencia(); });

aplicarApariencia();
pintarVista();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

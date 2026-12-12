// Lee un Word (.docx) en el navegador, sin librerías y sin subir nada: un .docx es un .zip con XML adentro.
// leerDocx(bytes) → { parrafos, tablas, figuras, notas, idioma }
// Cada párrafo: { texto, cursivas: [[ini, fin]], negrita, estilo, nivel (título 1-9 o 0), centrado,
//                 francesa (sangría francesa), enTabla, dibujos, zona: "cuerpo" | "nota" }
// Funciona igual en Node (para las pruebas) porque no usa DOMParser.

// ---------- zip ----------
async function inflar(datos) {
  const ds = new DecompressionStream("deflate-raw");
  const flujo = new Blob([datos]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

export async function abrirZip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // El directorio central está al final; se busca su firma desde atrás (puede haber un comentario).
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw Object.assign(new Error("No parece un archivo .docx (no es un zip)."), { code: "NO_ZIP" });
  const total = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const entradas = new Map();
  const dec = new TextDecoder();
  for (let n = 0; n < total; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true);
    const tamComp = v.getUint32(p + 20, true);
    const largoNombre = v.getUint16(p + 28, true);
    const largoExtra = v.getUint16(p + 30, true);
    const largoComent = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = dec.decode(b.subarray(p + 46, p + 46 + largoNombre));
    entradas.set(nombre, { metodo, tamComp, local });
    p += 46 + largoNombre + largoExtra + largoComent;
  }
  return {
    nombres: [...entradas.keys()],
    async texto(nombre) {
      const e = entradas.get(nombre);
      if (!e) return null;
      const ini = e.local + 30 + v.getUint16(e.local + 26, true) + v.getUint16(e.local + 28, true);
      const crudo = b.subarray(ini, ini + e.tamComp);
      const datos = e.metodo === 0 ? crudo : e.metodo === 8 ? await inflar(crudo) : null;
      if (!datos) throw Object.assign(new Error("El .docx usa una compresión que no conozco."), { code: "COMPRESION" });
      return new TextDecoder().decode(datos);
    },
  };
}

// ---------- XML ----------
const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const desescapar = (t) => t.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTIDADES[e] ?? m;
});
function atributos(s) {
  const a = {};
  for (const m of s.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) a[m[1]] = desescapar(m[3] ?? m[4] ?? "");
  return a;
}
// Árbol mínimo: { n: nombre, a: atributos, h: hijos } y texto como cadenas.
export function arbolXML(xml) {
  const raiz = { n: "#raiz", a: {}, h: [] };
  const pila = [raiz];
  const re = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)([^>]*?)(\/?)>|([^<]+)/g;
  for (const m of xml.matchAll(re)) {
    const tope = pila[pila.length - 1];
    if (m[1] !== undefined) tope.h.push(m[1]);
    else if (m[3]) {
      if (m[2]) {
        // cierre: sube hasta el elemento con ese nombre (tolera XML algo desordenado)
        for (let i = pila.length - 1; i > 0; i--) if (pila[i].n === m[3]) { pila.length = i; break; }
      } else {
        const nodo = { n: m[3], a: atributos(m[4]), h: [] };
        tope.h.push(nodo);
        if (!m[5]) pila.push(nodo);
      }
    } else if (m[6] !== undefined && tope.n === "w:t") {
      tope.h.push(desescapar(m[6])); // solo interesa el texto visible (w:t); instrText y delText se ignoran
    }
  }
  return raiz;
}
const hijo = (nodo, nombre) => nodo?.h?.find((x) => typeof x === "object" && x.n === nombre);
const hijos = (nodo, nombre) => (nodo?.h || []).filter((x) => typeof x === "object" && x.n === nombre);
const activo = (nodo) => !!nodo && !["0", "false", "off", "none"].includes(String(nodo.a["w:val"] ?? "1").toLowerCase());

// ---------- estilos ----------
function leerEstilos(xml) {
  const estilos = new Map();
  if (!xml) return estilos;
  const raiz = arbolXML(xml);
  const lista = hijo(raiz, "w:styles");
  for (const s of hijos(lista, "w:style")) {
    const id = s.a["w:styleId"];
    const pPr = hijo(s, "w:pPr");
    const rPr = hijo(s, "w:rPr");
    const ind = hijo(pPr, "w:ind");
    const outline = hijo(pPr, "w:outlineLvl");
    estilos.set(id, {
      id,
      tipo: s.a["w:type"],
      nombre: hijo(s, "w:name")?.a["w:val"] || id,
      base: hijo(s, "w:basedOn")?.a["w:val"] || null,
      nivel: outline ? Number(outline.a["w:val"]) + 1 : null,
      francesa: ind ? Number(ind.a["w:hanging"] || 0) > 0 : null,
      centrado: hijo(pPr, "w:jc") ? hijo(pPr, "w:jc").a["w:val"] === "center" : null,
      b: hijo(rPr, "w:b") ? activo(hijo(rPr, "w:b")) : null,
      i: hijo(rPr, "w:i") ? activo(hijo(rPr, "w:i")) : null,
    });
  }
  return estilos;
}
// Sube por "basedOn" hasta encontrar el valor.
function deEstilo(estilos, id, campo) {
  for (let s = estilos.get(id), vueltas = 0; s && vueltas < 20; s = estilos.get(s.base), vueltas++) {
    if (s[campo] !== null && s[campo] !== undefined) return s[campo];
  }
  return null;
}
function nivelDeNombre(nombre) {
  const m = String(nombre || "").match(/^(?:heading|t[ií]tulo|encabezado|ttulo)\s*(\d)$/i);
  if (m) return Number(m[1]);
  if (/^(title|t[ií]tulo)$/i.test(nombre || "")) return 1;
  return null;
}

// ---------- documento ----------
function leerParrafos(raizCuerpo, estilos, zona) {
  const parrafos = [];
  const tablas = [];
  const figuras = [];
  let enTabla = 0;

  function parrafo(p) {
    const pPr = hijo(p, "w:pPr");
    const idEstilo = hijo(pPr, "w:pStyle")?.a["w:val"] || "Normal";
    const nombreEstilo = estilos.get(idEstilo)?.nombre || idEstilo;
    const ind = hijo(pPr, "w:ind");
    const outline = hijo(pPr, "w:outlineLvl");
    const jc = hijo(pPr, "w:jc");
    let nivel = outline ? Number(outline.a["w:val"]) + 1 : null;
    if (nivel === null) nivel = nivelDeNombre(nombreEstilo) ?? deEstilo(estilos, idEstilo, "nivel");
    if (nivel === null) { for (let s = estilos.get(idEstilo), k = 0; s && k < 20; s = estilos.get(s.base), k++) { const n = nivelDeNombre(s.nombre); if (n) { nivel = n; break; } } }
    if (nivel > 9) nivel = null;
    const francesa = ind ? (ind.a["w:hanging"] !== undefined ? Number(ind.a["w:hanging"]) > 0 : !!deEstilo(estilos, idEstilo, "francesa")) : !!deEstilo(estilos, idEstilo, "francesa");
    const centrado = jc ? jc.a["w:val"] === "center" : !!deEstilo(estilos, idEstilo, "centrado");
    const bEstilo = !!deEstilo(estilos, idEstilo, "b");
    const iEstilo = !!deEstilo(estilos, idEstilo, "i");

    let texto = "";
    const cursivas = [];
    let letrasNegrita = 0;
    let letras = 0;
    let dibujos = 0;
    const campos = []; // códigos de campo (Zotero, Mendeley, referencias cruzadas): se lee el resultado, no la instrucción

    function corrida(r) {
      const rPr = hijo(r, "w:rPr");
      const rStyle = hijo(rPr, "w:rStyle")?.a["w:val"];
      const b = hijo(rPr, "w:b") ? activo(hijo(rPr, "w:b")) : (rStyle && deEstilo(estilos, rStyle, "b")) ?? bEstilo;
      const it = hijo(rPr, "w:i") ? activo(hijo(rPr, "w:i")) : (rStyle && deEstilo(estilos, rStyle, "i")) ?? iEstilo;
      for (const x of r.h) {
        if (typeof x !== "object") continue;
        if (x.n === "w:fldChar") {
          const t = x.a["w:fldCharType"];
          if (t === "begin") campos.push("instr");
          else if (t === "separate" && campos.length) campos[campos.length - 1] = "res";
          else if (t === "end") campos.pop();
          continue;
        }
        if (campos.includes("instr")) continue;
        let t = "";
        if (x.n === "w:t") t = x.h.filter((y) => typeof y === "string").join("");
        else if (x.n === "w:tab") t = "\t";
        else if (x.n === "w:br" || x.n === "w:cr") t = x.a["w:type"] === "page" ? " " : "\n";
        else if (x.n === "w:noBreakHyphen") t = "-";
        else if (x.n === "w:softHyphen") t = "";
        else if (x.n === "w:sym") t = x.a["w:char"] ? String.fromCharCode(parseInt(x.a["w:char"], 16) & 0xffff) : "";
        else if (x.n === "w:drawing" || x.n === "w:pict" || x.n === "w:object") { dibujos++; continue; }
        else if (x.n === "mc:AlternateContent") { if (buscar(x, ["w:drawing", "w:pict"])) dibujos++; continue; }
        if (!t) continue;
        const ini = texto.length;
        texto += t;
        const visibles = t.replace(/\s/g, "").length;
        letras += visibles;
        if (b) letrasNegrita += visibles;
        if (it && t.trim()) {
          const ultima = cursivas[cursivas.length - 1];
          if (ultima && ultima[1] === ini) ultima[1] = texto.length;
          else cursivas.push([ini, texto.length]);
        }
      }
    }
    function recorrer(nodo) {
      for (const x of nodo.h) {
        if (typeof x !== "object") continue;
        if (x.n === "w:r") corrida(x);
        else if (x.n === "w:del" || x.n === "w:moveFrom" || x.n === "w:pPr") continue; // cambios borrados
        else if (x.n === "w:fldSimple") recorrer(x); // muestra su resultado
        else recorrer(x); // hipervínculos, inserciones, smartTags, sdt…
      }
    }
    recorrer(p);
    // El texto de campos simples de cita (fldSimple) sí se muestra; el de instrucciones no.
    parrafos.push({
      texto, cursivas, negrita: letras > 0 && letrasNegrita / letras > 0.9, estilo: nombreEstilo, nivel: nivel || 0,
      centrado, francesa, enTabla: enTabla > 0, dibujos, zona,
    });
    if (dibujos && !enTabla) figuras.push({ parrafo: parrafos.length - 1, cuantos: dibujos });
    if (dibujos && enTabla) figuras.push({ parrafo: parrafos.length - 1, cuantos: dibujos, enTabla: true });
  }
  function buscar(nodo, nombres) {
    for (const x of nodo.h || []) {
      if (typeof x !== "object") continue;
      if (nombres.includes(x.n)) return true;
      if (buscar(x, nombres)) return true;
    }
    return false;
  }
  function bloque(nodo) {
    for (const x of nodo.h) {
      if (typeof x !== "object") continue;
      if (x.n === "w:p") parrafo(x);
      else if (x.n === "w:tbl") {
        if (!enTabla) tablas.push({ parrafo: parrafos.length, filas: hijos(x, "w:tr").length });
        enTabla++;
        bloque(x);
        enTabla--;
      } else if (x.n === "w:sectPr") continue;
      else bloque(x); // filas, celdas, sdt, notas
    }
  }
  bloque(raizCuerpo);
  return { parrafos, tablas, figuras };
}

const PALABRAS_ES = /\b(que|los|las|del|para|por|una|con|como|más|según|también|entre|sobre|este|esta)\b/gi;
const PALABRAS_EN = /\b(the|and|with|that|from|this|which|were|have|been|between|their|these)\b/gi;
export function idiomaDe(texto) {
  const es = (texto.match(PALABRAS_ES) || []).length;
  const en = (texto.match(PALABRAS_EN) || []).length;
  return en > es * 1.3 ? "en" : "es";
}

export async function leerDocx(bytes) {
  const zip = await abrirZip(bytes);
  const doc = await zip.texto("word/document.xml");
  if (!doc) throw Object.assign(new Error("Este archivo no tiene el texto de un Word. ¿Es un .docx?"), { code: "SIN_DOCUMENTO" });
  const estilos = leerEstilos(await zip.texto("word/styles.xml"));
  const cuerpo = hijo(hijo(arbolXML(doc), "w:document"), "w:body");
  if (!cuerpo) throw Object.assign(new Error("No encontré el cuerpo del documento."), { code: "SIN_CUERPO" });
  const { parrafos, tablas, figuras } = leerParrafos(cuerpo, estilos, "cuerpo");
  // Notas al pie y al final: sus citas también cuentan.
  const notas = [];
  for (const [archivo, etiqueta] of [["word/footnotes.xml", "w:footnote"], ["word/endnotes.xml", "w:endnote"]]) {
    const xml = await zip.texto(archivo);
    if (!xml) continue;
    const raiz = arbolXML(xml);
    const cont = raiz.h.find((x) => typeof x === "object");
    for (const n of hijos(cont, etiqueta)) {
      if (n.a["w:type"] && n.a["w:type"] !== "normal") continue; // separadores
      notas.push(...leerParrafos(n, estilos, "nota").parrafos);
    }
  }
  const todo = parrafos.map((p) => p.texto).join("\n");
  return { parrafos, tablas, figuras, notas, idioma: idiomaDe(todo) };
}

// Texto pegado (sin formato): cada línea es un párrafo. Sin cursivas ni sangrías.
export function desdeTexto(texto) {
  const parrafos = String(texto).replace(/\r/g, "").split("\n").map((t) => ({
    texto: t, cursivas: [], negrita: false, estilo: "Normal", nivel: 0, centrado: false, francesa: null, enTabla: false, dibujos: 0, zona: "cuerpo",
  }));
  return { parrafos, tablas: [], figuras: [], notas: [], idioma: idiomaDe(texto), pegado: true };
}

// Revisor APA 7: lee el modelo de docx.js y devuelve citas, referencias, tablas, figuras y avisos.
// Puro (sin DOM): se prueba con `npm run probar`.
// analizar(doc, { idioma }) → { idioma, citas, referencias, etiquetas, avisos, cifras, rango }

export const VERSION_REVISOR = "0.2.0";

// ---------- utilidades ----------
export const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const plano = (s) => norm(s).replace(/ /g, "");
const PARTICULA = "(?:(?:de|del|la|las|los|van|von|der|den|da|das|di|du|dos|le|lo|mc|st\\.?|y)\\s+)";
const MAYUS = "[\\p{Lu}]";
const PALABRA_NOMBRE = `${MAYUS}[\\p{L}'’\\-]*\\.?`;
const ANIO = "(?:\\d{4}(?:\\/\\d{4})?[a-z]?|s\\.\\s?f\\.|n\\.\\s?d\\.|en prensa|in press)";
const RE_ANIO_SOLO = new RegExp(`^${ANIO}$`, "i");
const RE_REF_TITULO = /^(?:\d+[.)]?\s*)?(referencias(?:\s+bibliogr[aá]ficas)?|bibliograf[ií]a|references|reference list|lista de referencias|obras citadas|works cited|fuentes citadas)\s*:?\s*\d*$/i;
const RE_ANEXO = /^(?:\d+[.)]?\s*)?(anexos?|ap[eé]ndices?|appendix|appendices)\b/i;
const PREFIJOS = /^(?:(?:v[ée]ase(?:\s+tambi[eé]n)?|ver|cf\.?|e\.\s?g\.,?|i\.\s?e\.,?|p\.\s?ej\.,?|por ejemplo,?|como|see(?:\s+also)?|also|tambi[eé]n|seg[uú]n|citado en|cited in|en)\s+)+/i;
const ES_EN = { es: { y: "y", sf: "s.f." }, en: { y: "and", sf: "n.d." } };

function anioNorm(a) {
  const t = String(a || "").toLowerCase().replace(/\s/g, "");
  if (/^(s\.f\.|n\.d\.)$/.test(t)) return { base: "sf", sufijo: "" };
  if (/^(enprensa|inpress)$/.test(t)) return { base: "prensa", sufijo: "" };
  const m = t.match(/^(\d{4})(?:\/(\d{4}))?([a-z]?)$/);
  if (!m) return { base: t, sufijo: "" };
  return { base: m[2] || m[1], original: m[2] ? m[1] : "", sufijo: m[3] || "" };
}
const anioTexto = (a) => (a.base === "sf" ? "s.f." : a.base === "prensa" ? "en prensa" : a.base) + (a.sufijo || "");

// Separa "Pérez, Ruiz y López" en ["Pérez", "Ruiz", "López"] y avisa si trae et al.
export function partirAutoresCita(texto) {
  let t = String(texto || "").trim().replace(/[,\s]+$/, "");
  const etAlRe = /,?\s*(?:et\.?\s*al\.?|y\s+cols?\.?|y\s+otros|and\s+colleagues|y\s+colaboradores)\s*$/i;
  const etAlBruto = (t.match(etAlRe) || [""])[0].trim().replace(/^,\s*/, "");
  const etAl = !!etAlBruto;
  t = t.replace(etAlRe, "").trim();
  const nombres = t.split(/\s*,\s*(?:&|y|and|e)\s+|\s+(?:&|y|and|e)\s+(?=\p{Lu})|\s*&\s*|\s*,\s*/u).map((x) => x.trim()).filter(Boolean);
  const conector = /&/.test(t) ? "&" : /\s(?:y|e)\s/.test(t) ? "y" : /\sand\s/.test(t) ? "and" : "";
  return { nombres, etAl, etAlBruto, conector };
}

// ---------- referencias ----------
const RE_ANIO_REF = new RegExp(`\\(\\s*(${ANIO})(?:\\s*,\\s*[^)]{0,40})?\\s*\\)`, "i");
const RE_INICIALES = /^(?:\p{Lu}\.?\s*[-‐]?\s*)+$/u;
const RE_ROL = /\s*\((?:eds?\.|comps?\.|coords?\.|dirs?\.|trad\.|trans\.|ed\.\s*y\s*trad\.)\)\s*/gi;

export function partirReferencia(texto) {
  const t = String(texto || "").replace(/\s+/g, " ").trim();
  const r = { texto: t, autoresTexto: "", autores: [], grupo: false, anio: null, anioBruto: "", titulo: "", fuente: "", tipo: "otro", nombresCompletos: false, inicialesSinPunto: false, iniTitulo: -1, finTitulo: -1, iniFuente: -1 };
  const m = t.match(RE_ANIO_REF);
  if (!m || m.index > 600) return r;
  r.anioBruto = m[1];
  r.anio = anioNorm(m[1]);
  r.autoresTexto = t.slice(0, m.index).trim().replace(/[.,\s]+$/, "");
  const resto = t.slice(m.index + m[0].length).replace(/^\.\s*/, "");
  const iniResto = t.length - resto.length;
  // Título: hasta el primer punto final de oración (no el de una sigla) o ? / !
  const mt = resto.match(/^(.+?[.?!])(?:\s+(?=\p{Lu}|\p{N}|https?:|En |In |\[)|$)/u);
  r.titulo = (mt ? mt[1] : resto).trim();
  r.iniTitulo = iniResto;
  r.finTitulo = iniResto + r.titulo.length;
  r.fuente = resto.slice(r.titulo.length).trim();
  r.iniFuente = r.fuente ? t.indexOf(r.fuente, r.finTitulo) : -1;

  const sinRol = t.slice(0, m.index).trim().replace(RE_ROL, " ").replace(/\s+/g, " ").trim();
  const piezas = sinRol.replace(/,?\s*(?:&|\by\b|\band\b)\s+(?=\p{Lu})/gu, ", ").split(/\s*,\s*/).map((x) => x.trim()).filter((x) => x && !/^(…|\.\.\.)$/.test(x));
  const autores = [];
  let parejas = 0;
  for (let i = 0; i < piezas.length; i++) {
    const a = piezas[i].replace(/^(…|\.\.\.)\s*/, "");
    const sig = piezas[i + 1];
    if (sig && RE_INICIALES.test(sig)) {
      autores.push(a);
      if (/\p{Lu}(?![.\p{Ll}])/u.test(sig)) r.inicialesSinPunto = true;
      parejas++;
      i++;
    } else if (sig && /^\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)*$/u.test(sig) && piezas.length % 2 === 0 && /^\p{Lu}/u.test(a)) {
      // "Pérez, Juan" (nombre completo en vez de iniciales)
      autores.push(a);
      r.nombresCompletos = true;
      parejas++;
      i++;
    } else autores.push(a);
  }
  if (!parejas) { r.autores = [sinRol.replace(/[.,\s]+$/, "")]; r.grupo = true; } else r.autores = autores;
  r.etAl = /\bet\.?\s*al\b/i.test(r.autoresTexto);
  // Tipo de fuente
  if (/^(En|In)\s/.test(r.fuente) || /\((?:Eds?|Comps?|Coords?)\.\)/i.test(r.fuente)) r.tipo = "capitulo";
  else if (/^[^,]{2,200},\s*\d+\s*(?:\(\s*[\w\-–\s]+\))?\s*,\s*(?:[\de]?\d+|art)/i.test(r.fuente) || /^[^,]{2,200},\s*\d+\s*\(\s*[\w\-–\s]+\)/.test(r.fuente)) r.tipo = "articulo";
  else if (/\[(?:tesis|trabajo de grado|tesis de|doctoral|master|maestr)/i.test(t)) r.tipo = "tesis";
  else if (/https?:\/\//i.test(r.fuente) && !/doi\.org/i.test(r.fuente) && !/editorial|press|ediciones|university|universidad/i.test(r.fuente)) r.tipo = "web";
  else if (r.fuente && r.fuente.length < 160) r.tipo = "libro";
  return r;
}

// Clave para ordenar alfabéticamente: apellidos letra por letra, "nada antes que algo".
const claveOrden = (r) => norm((r.grupo ? r.autores[0] : r.autores.join(" ")) || r.texto).replace(/^(the|el|la|los|las|un|una|a|an)\s+/, "");

// ---------- texto auxiliar ----------
function rangosDeCursiva(p) { return p.cursivas || []; }
function cursivaEn(p, ini, fin) {
  if (ini < 0 || fin <= ini) return 0;
  let n = 0;
  for (const [a, b] of rangosDeCursiva(p)) n += Math.max(0, Math.min(fin, b) - Math.max(ini, a));
  const visibles = fin - ini;
  return visibles ? n / visibles : 0;
}
export function tipoOracionMal(titulo) {
  const sinSub = titulo.replace(/[.?!]$/, "");
  const partes = sinSub.split(/[:?]\s+/);
  let largas = 0;
  let mayus = 0;
  for (const parte of partes) {
    const palabras = parte.split(/\s+/).slice(1);
    for (const w of palabras) {
      const limpia = w.replace(/^[("“«']+|[)"”»',;]+$/g, "");
      if (limpia.length < 4 || /^\p{Lu}{2,}/u.test(limpia) || /\d/.test(limpia)) continue;
      largas++;
      if (/^\p{Lu}/u.test(limpia)) mayus++;
    }
  }
  return largas >= 3 && mayus / largas > 0.6;
}
function extracto(texto, ini, fin, margen = 70) {
  const a = Math.max(0, ini - margen);
  const b = Math.min(texto.length, fin + margen);
  return (a > 0 ? "…" : "") + texto.slice(a, b).replace(/\s+/g, " ").trim() + (b < texto.length ? "…" : "");
}

// ---------- secciones ----------
export function ubicarReferencias(parrafos) {
  let inicio = -1;
  for (let i = parrafos.length - 1; i >= 0; i--) {
    const t = parrafos[i].texto.replace(/\s+/g, " ").trim();
    if (t.length < 60 && RE_REF_TITULO.test(t) && !parrafos[i].enTabla) {
      // Debe tener debajo algo con pinta de referencia (descarta el índice).
      const siguientes = parrafos.slice(i + 1, i + 8).filter((p) => p.texto.trim());
      if (siguientes.some((p) => RE_ANIO_REF.test(p.texto))) { inicio = i; break; }
    }
  }
  if (inicio < 0) return null;
  let fin = parrafos.length;
  for (let i = inicio + 1; i < parrafos.length; i++) {
    const p = parrafos[i];
    const t = p.texto.trim();
    if (!t) continue;
    if (RE_ANEXO.test(t) && t.length < 120) { fin = i; break; }
    if (p.nivel > 0 && t.length < 120 && !RE_ANIO_REF.test(t)) { fin = i; break; }
    if (/^(Tabla|Figura|Table|Figure)\s+\d+\.?$/.test(t)) { fin = i; break; }
  }
  return { titulo: inicio, inicio: inicio + 1, fin };
}

// ---------- citas ----------
const RE_PAREN = /\(([^()]{2,400})\)/g;
const RE_NOMBRES_FINAL = new RegExp(
  `((?:${PARTICULA}*${PALABRA_NOMBRE})(?:\\s+${PARTICULA}*${PALABRA_NOMBRE})*` +
  `(?:\\s*,\\s*${PARTICULA}*${PALABRA_NOMBRE}(?:\\s+${PALABRA_NOMBRE})*)*` +
  `(?:,?\\s+(?:y|e|&|and)\\s+${PARTICULA}*${PALABRA_NOMBRE}(?:\\s+${PARTICULA}*${PALABRA_NOMBRE})*)?` +
  `(?:\\s+(?:et\\.?\\s*al\\.?|y\\s+cols?\\.?|y\\s+otros|y\\s+colaboradores))?` +
  `(?:\\s*\\[[^\\]]{1,20}\\])?)\\s*$`, "u");
const NO_NOMBRES = new Set(["en", "el", "la", "los", "las", "segun", "para", "como", "desde", "hasta", "durante", "entre", "por", "tras", "ademas", "asimismo", "sin", "con", "año", "ano", "ley", "decreto", "articulo", "tabla", "figura", "table", "figure", "in", "the", "since", "during", "et", "al", "of", "y", "a", "este", "esta", "estos", "estas", "su", "sus", "un", "una", "del", "al", "por", "que", "cuando", "aunque", "ya", "pero", "mientras", "hacia"]);

function piezaParentetica(cruda) {
  const pieza = cruda.trim();
  const sinPrefijo = pieza.replace(PREFIJOS, "");
  const re = new RegExp(`^(.+?)(,?)\\s+(${ANIO}(?:\\s*,\\s*${ANIO})*)\\s*(?:,\\s*(.+))?$`, "iu");
  const m = sinPrefijo.match(re);
  if (!m) return null;
  const autores = m[1].trim();
  if (!/^\p{Lu}|^\p{Lu}/u.test(autores) && !/^[“"«]/.test(autores)) return null;
  if (/[=<>±%]|\d/.test(autores.replace(/\[[^\]]*\]/g, ""))) return null;
  if (autores.split(/\s+/).length > 14) return null;
  const anios = m[3].split(/\s*,\s*/);
  return { autores, sinComa: !m[2] && !/\]$/.test(autores) ? true : false, anios, localizador: (m[4] || "").trim(), prefijo: pieza.slice(0, pieza.length - sinPrefijo.length).trim() };
}

function sigla(autores) {
  const m = autores.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  return m ? { nombre: m[1].trim(), sigla: m[2].trim() } : null;
}

export function extraerCitas(parrafo, indice) {
  const citas = [];
  const texto = parrafo.texto;
  for (const m of texto.matchAll(RE_PAREN)) {
    const dentro = m[1];
    const iniParen = m.index;
    const finParen = m.index + m[0].length;
    const piezas = dentro.split(/\s*;\s*/);
    // Narrativa: "(2020)" o "(2020, p. 12)" después de nombres
    const soloAnio = dentro.match(new RegExp(`^\\s*(${ANIO}(?:\\s*,\\s*${ANIO})*)\\s*(?:,\\s*(.+))?$`, "i"));
    if (soloAnio) {
      const antes = texto.slice(Math.max(0, iniParen - 160), iniParen).replace(/\s+$/, "");
      const mn = antes.match(RE_NOMBRES_FINAL);
      if (!mn) continue;
      let nombres = mn[1].trim();
      // Quita palabras iniciales que no son apellidos ("Según", "En su estudio, Pérez")
      const palabras = nombres.split(/\s+/);
      while (palabras.length > 1 && (NO_NOMBRES.has(norm(palabras[0])) || /^(?:Según|Para|Como|Desde|Por|En|Durante|Así|Además|Asimismo|Sin|Con|Cuando|Aunque|Mientras|Hacia|Tanto|También|In|As|For|According)$/.test(palabras[0]))) palabras.shift();
      nombres = palabras.join(" ");
      if (NO_NOMBRES.has(norm(nombres)) || nombres.length < 2) continue;
      const inicio = texto.lastIndexOf(nombres, iniParen);
      const palabraAntes = (texto.slice(0, Math.max(0, inicio)).match(/(\p{L}+)\s*$/u) || ["", ""])[1];
      const anios = soloAnio[1].split(/\s*,\s*/);
      const s = sigla(nombres);
      for (const a of anios) {
        citas.push({
          parrafo: indice, zona: parrafo.zona, tipo: "narrativa", ini: inicio >= 0 ? inicio : iniParen, fin: finParen,
          bruto: texto.slice(inicio >= 0 ? inicio : iniParen, finParen), autoresTexto: s ? s.nombre : nombres, sigla: s?.sigla || "",
          anioBruto: a, anio: anioNorm(a), localizador: (soloAnio[2] || "").trim(), grupoParen: [iniParen, finParen], sinComa: false,
          variasEnParen: 1, ordenParen: 0, palabraAntes,
        });
      }
      continue;
    }
    let pos = iniParen + 1;
    const enEste = [];
    // "Beck, 1976, como se citó en Clark & Beck, 2010": la primera es la fuente original (no va en la lista).
    const piezasSec = [];
    for (const pz of piezas) {
      const ms = pz.split(/,?\s+(?:como se cit[oó] en|citado en|as cited in)\s+/i);
      if (ms.length === 2) piezasSec.push({ t: ms[0], original: true }, { t: ms[1] });
      else piezasSec.push({ t: pz });
    }
    for (const { t: cruda, original } of piezasSec) {
      const desde = texto.indexOf(cruda.trim(), pos);
      pos = desde >= 0 ? desde + cruda.trim().length : pos;
      const p = piezaParentetica(cruda);
      if (!p) continue;
      const s = sigla(p.autores);
      for (const a of p.anios) {
        enEste.push({
          parrafo: indice, zona: parrafo.zona, tipo: "parentetica", ini: desde >= 0 ? desde : iniParen, fin: desde >= 0 ? desde + cruda.trim().length : finParen,
          bruto: cruda.trim(), autoresTexto: s ? s.nombre : p.autores, sigla: s?.sigla || "", anioBruto: a, anio: anioNorm(a),
          localizador: p.localizador, grupoParen: [iniParen, finParen], sinComa: p.sinComa, prefijo: p.prefijo, original: !!original,
        });
      }
    }
    enEste.forEach((c, i) => { c.variasEnParen = enEste.length; c.ordenParen = i; });
    citas.push(...enEste);
  }
  return citas;
}

// ---------- coincidencia cita ↔ referencia ----------
function apellidoIgual(a, b) {
  const x = plano(a);
  const y = plano(b);
  if (!x || !y) return 0;
  if (x === y) return 2;
  // "García" en la cita y "García Márquez" en la referencia (dos apellidos), o con partícula
  const nx = norm(a).split(" ");
  const ny = norm(b).split(" ").filter((w) => !/^(de|del|la|las|los|van|von|der|den|da|di|du|dos|le)$/.test(w));
  const nxs = nx.filter((w) => !/^(de|del|la|las|los|van|von|der|den|da|di|du|dos|le)$/.test(w));
  if (nxs.length && ny.length && nxs.join("") === ny.join("")) return 2;
  if (nxs.length && ny.length && (ny[0] === nxs[0] || ny.join("").startsWith(nxs.join("")))) return 1;
  return 0;
}

function emparejar(cita, refs, alias) {
  let { nombres, etAl } = partirAutoresCita(cita.autoresTexto);
  // Sigla ya definida: "OMS" → "Organización Mundial de la Salud"
  if (nombres.length === 1 && alias.has(plano(nombres[0]))) nombres = [alias.get(plano(nombres[0]))];
  const intentos = [nombres];
  // En narrativa pueden sobrar palabras al principio ("Freud Sigmund"?): prueba quitando
  if (cita.tipo === "narrativa" && nombres.length >= 1) {
    const w = nombres[0].split(/\s+/);
    for (let k = 1; k < w.length; k++) intentos.push([w.slice(k).join(" "), ...nombres.slice(1)]);
  }
  let mejor = null;
  for (const ns of intentos) {
    for (const r of refs) {
      if (!r.anio) continue;
      const puntos = apellidoIgual(ns[0], r.autores[0]) || (r.grupo && plano(r.autores[0]).includes(plano(ns[0])) && plano(ns[0]).length > 5 ? 1 : 0);
      if (!puntos) continue;
      const mismoAnio = r.anio.base === cita.anio.base && (r.anio.sufijo || "") === (cita.anio.sufijo || "");
      const anioBase = r.anio.base === cita.anio.base;
      let resto = 0;
      for (let i = 1; i < ns.length; i++) if (r.autores.slice(1).some((x) => apellidoIgual(ns[i], x))) resto++;
      const puntaje = puntos * 10 + (mismoAnio ? 100 : anioBase ? 50 : 0) + resto * 5;
      if (!mejor || puntaje > mejor.puntaje) mejor = { ref: r, puntaje, mismoAnio, anioBase, ns, resto };
    }
    if (mejor && mejor.mismoAnio) break;
  }
  return { mejor, nombres: mejor?.ns || nombres, etAl };
}

// ---------- tablas y figuras ----------
const RE_ETIQUETA = /^(Tabla|Table|Figura|Figure)\s+(\d+)(?:\s*([.:\-–—])?\s*(.*))?$/;
const RE_MENCION = /\b(tablas?|tables?|figuras?|figures?|fig\.)\s+(\d+)(?:\s*(?:y|a|and|to|-|–)\s*(\d+))?/gi;

function revisarTablasYFiguras(doc, cuerpo, aviso, conFormato) {
  const P = doc.parrafos;
  const etiquetas = [];
  for (const i of cuerpo) {
    const t = P[i].texto.replace(/\s+/g, " ").trim();
    if (!t || t.length > 240) continue;
    const m = t.match(RE_ETIQUETA);
    if (!m) continue;
    // Una oración que empieza con "Tabla 2 muestra…" no es una etiqueta.
    if (m[4] && !m[3] && /^\p{Ll}/u.test(m[4])) continue;
    const tipo = /^tab/i.test(m[1]) ? "tabla" : "figura";
    etiquetas.push({ tipo, n: Number(m[2]), parrafo: i, palabra: m[1], titulo: m[4] || "", mismaLinea: !!(m[4] && m[4].trim()), separador: m[3] || "" });
  }
  const nombre = (t) => (t === "tabla" ? "Tabla" : "Figura");
  for (const tipo of ["tabla", "figura"]) {
    const lista = etiquetas.filter((e) => e.tipo === tipo);
    const vistos = new Map();
    lista.forEach((e, k) => {
      if (vistos.has(e.n)) aviso("error", "tablas", `${nombre(tipo)} ${e.n} está repetida.`, "Cada tabla y figura lleva un número distinto, en el orden en que aparecen.", e.parrafo);
      vistos.set(e.n, e);
      const esperado = k + 1;
      if (e.n !== esperado && !vistos.has(esperado)) aviso("error", "tablas", `La numeración salta: aparece ${nombre(tipo)} ${e.n} donde iba la ${esperado}.`, "Numera tablas y figuras 1, 2, 3… en el orden en que aparecen.", e.parrafo);
      if (e.mismaLinea) aviso("aviso", "tablas", `${nombre(tipo)} ${e.n}: el título va en la línea de abajo.`, `APA 7: «${nombre(tipo)} ${e.n}» en negrita en una línea, y el título en cursiva en la siguiente, sin punto después del número.`, e.parrafo);
      else if (conFormato) {
        if (!P[e.parrafo].negrita) aviso("idea", "tablas", `${nombre(tipo)} ${e.n}: la etiqueta va en negrita.`, "", e.parrafo);
        const sig = cuerpo.find((j) => j > e.parrafo && P[j].texto.trim());
        if (sig !== undefined && P[sig].texto.trim().length < 250 && cursivaEn(P[sig], 0, P[sig].texto.length) < 0.6) aviso("idea", "tablas", `${nombre(tipo)} ${e.n}: el título va en cursiva.`, P[sig].texto.trim().slice(0, 120), sig);
        if (e.separador === "." || /\.$/.test(P[e.parrafo].texto.trim())) aviso("idea", "tablas", `${nombre(tipo)} ${e.n}: sin punto después del número.`, "", e.parrafo);
      }
    });
    // Menciones en el texto
    const menciones = [];
    for (const i of cuerpo) {
      if (etiquetas.some((e) => e.parrafo === i)) continue;
      for (const m of P[i].texto.matchAll(RE_MENCION)) {
        const esTabla = /^tab/i.test(m[1]);
        if ((tipo === "tabla") !== esTabla) continue;
        const a = Number(m[2]);
        const b = m[3] ? Number(m[3]) : a;
        for (let n = a; n <= Math.min(b, a + 30); n++) menciones.push({ n, parrafo: i, minuscula: /^\p{Ll}/u.test(m[1]), ini: m.index, fin: m.index + m[0].length, texto: m[0] });
      }
    }
    for (const e of lista) {
      const suyas = menciones.filter((x) => x.n === e.n);
      e.menciones = suyas.length;
      if (!suyas.length) aviso("aviso", "tablas", `${nombre(tipo)} ${e.n} no se menciona en el texto.`, `Cada ${tipo} se presenta en el texto («como muestra la ${nombre(tipo)} ${e.n}») antes de aparecer.`, e.parrafo);
      else if (suyas[0].parrafo > e.parrafo) aviso("idea", "tablas", `${nombre(tipo)} ${e.n} se menciona después de aparecer.`, "Lo usual es mencionarla primero y ponerla después.", suyas[0].parrafo);
    }
    const huerfanas = new Set();
    for (const x of menciones) {
      if (!lista.some((e) => e.n === x.n) && !huerfanas.has(x.n)) {
        huerfanas.add(x.n);
        aviso(lista.length ? "error" : "aviso", "tablas", `El texto menciona la ${nombre(tipo)} ${x.n}, pero no encontré esa ${tipo}.`, lista.length ? "" : `No encontré etiquetas «${nombre(tipo)} N» en el documento; si tus ${tipo}s son imágenes con el título adentro, revísalo a mano.`, x.parrafo, x.ini, x.fin);
      }
    }
    const minus = menciones.filter((x) => x.minuscula);
    if (minus.length) aviso("aviso", "tablas", `${minus.length === 1 ? "Una mención" : `${minus.length} menciones`} a ${tipo}s en minúscula («${minus[0].texto}»).`, `APA 7 escribe con mayúscula la palabra y el número: «la ${nombre(tipo)} ${minus[0].n}».`, minus[0].parrafo, minus[0].ini, minus[0].fin);
  }
  // Tablas y figuras sin etiqueta
  const nTablas = doc.tablas.length;
  const nEtTablas = etiquetas.filter((e) => e.tipo === "tabla").length;
  if (nTablas > nEtTablas) aviso("aviso", "tablas", `Hay ${nTablas} ${nTablas === 1 ? "tabla" : "tablas"} en el documento y ${nEtTablas} con etiqueta «Tabla N».`, "Si alguna es solo para acomodar el texto (la portada, por ejemplo), ignora este aviso.", doc.tablas[nEtTablas]?.parrafo ?? null);
  const nFiguras = doc.figuras.filter((f) => !f.enTabla).length;
  const nEtFiguras = etiquetas.filter((e) => e.tipo === "figura").length;
  if (nFiguras > nEtFiguras) aviso("aviso", "tablas", `Hay ${nFiguras} ${nFiguras === 1 ? "imagen" : "imágenes"} y ${nEtFiguras} con etiqueta «Figura N».`, "Cada figura lleva su etiqueta y su título arriba. Ignóralo si alguna es un logo de portada.", null);
  return etiquetas;
}

// ---------- títulos (encabezados) ----------
function revisarTitulos(doc, cuerpo, rango, aviso, conFormato) {
  const P = doc.parrafos;
  const titulos = cuerpo.filter((i) => P[i].nivel > 0 && P[i].texto.trim() && P[i].zona === "cuerpo");
  let anterior = 0;
  for (const i of titulos) {
    const n = P[i].nivel;
    if (anterior && n > anterior + 1) aviso("aviso", "titulos", `El título «${P[i].texto.trim().slice(0, 60)}» salta del nivel ${anterior} al ${n}.`, "APA 7 baja de a un nivel: después de un título de nivel 1 va uno de nivel 2.", i);
    anterior = n;
    if (conFormato && /[.:]$/.test(P[i].texto.trim()) && n <= 2) aviso("idea", "titulos", `El título «${P[i].texto.trim().slice(0, 60)}» termina en punto o dos puntos.`, "En APA 7 los niveles 1 y 2 van sin punto final.", i);
  }
  if (conFormato && rango) {
    const t = P[rango.titulo];
    if (!t.centrado || !t.negrita) aviso("aviso", "titulos", `El título «${t.texto.trim()}» va centrado y en negrita.`, "Es como un título de nivel 1 en APA 7.", rango.titulo);
  }
  return titulos.length;
}

// ---------- análisis completo ----------
export function analizar(doc, opciones = {}) {
  const idioma = opciones.idioma && opciones.idioma !== "auto" ? opciones.idioma : doc.idioma || "es";
  const P = doc.parrafos;
  const conFormato = !doc.pegado;
  const avisos = [];
  const aviso = (tipo, categoria, texto, detalle = "", parrafo = null, ini = null, fin = null, zona = "cuerpo") =>
    avisos.push({ tipo, categoria, texto, detalle, parrafo, ini, fin, zona });

  const rango = ubicarReferencias(P);
  const indicesRef = rango ? [...Array(rango.fin - rango.inicio).keys()].map((k) => k + rango.inicio).filter((i) => P[i].texto.trim()) : [];
  const enRef = new Set(indicesRef);
  if (rango) enRef.add(rango.titulo);
  const cuerpo = P.map((_, i) => i).filter((i) => !enRef.has(i));
  if (!rango) aviso("error", "referencias", "No encontré la lista de referencias.", "Busco un título «Referencias» (o «Bibliografía», «References») con entradas debajo que tengan el año entre paréntesis.");

  // Referencias
  const referencias = indicesRef.map((i, k) => ({ id: `r${k + 1}`, parrafo: i, ...partirReferencia(P[i].texto), citas: 0 }));
  const alias = new Map();
  for (const r of referencias) {
    const p = P[r.parrafo];
    const corto = r.texto.slice(0, 70) + (r.texto.length > 70 ? "…" : "");
    const avisoRef = (tipo, texto, detalle = "") => aviso(tipo, "referencias", texto, detalle || corto, r.parrafo);
    if (!r.anio) { avisoRef("error", "Referencia sin año entre paréntesis después de los autores.", corto); continue; }
    if (r.etAl) avisoRef("error", "La referencia usa «et al.»: en la lista van todos los autores (hasta 20).");
    if (r.nombresCompletos) avisoRef("aviso", "Autores con el nombre completo: APA usa el apellido y las iniciales (Pérez, J. A.).");
    if (r.inicialesSinPunto) avisoRef("aviso", "Iniciales sin punto (va «Pérez, J. A.»).");
    if (/\bdoi:\s*10\./i.test(r.texto) || /(?:dx\.)?doi\.org/i.test(r.texto) && /http:\/\/|dx\.doi/i.test(r.texto)) avisoRef("aviso", "El DOI va como enlace: https://doi.org/10…");
    else if (/(?<!doi\.org\/)\b10\.\d{4,9}\/\S+/i.test(r.texto) && !/doi\.org\//i.test(r.texto)) avisoRef("aviso", "El DOI va como enlace: https://doi.org/10…");
    if (/\b(recuperado de|retrieved from|disponible en|extra[ií]do de)\b/i.test(r.texto) && !/\b(recuperado el|retrieved [a-z]+ \d)/i.test(r.texto)) avisoRef("aviso", "APA 7 ya no usa «Recuperado de»: va solo el enlace.");
    if (!/[.]$/.test(r.texto) && !/(https?:\/\/\S+|doi\.org\/\S+|\b10\.\d{4,9}\/\S+)$/i.test(r.texto)) avisoRef("idea", "Falta el punto final de la referencia.");
    if (r.tipo === "articulo" && /\bpp?\.\s*\d/.test(r.fuente)) avisoRef("aviso", "En artículos de revista las páginas van sin «pp.»: Revista, 12(3), 45–67.");
    if (/\b\d+\s*-\s*\d+\b/.test(r.fuente.replace(/https?:\/\/\S+/g, "")) && /\d+\s*-\s*\d+/.test(r.fuente.replace(/https?:\/\/\S+/g, "").replace(/\(\d+-\d+\)/g, ""))) avisoRef("idea", "El rango de páginas va con raya corta (45–67), no con guion.");
    if (r.titulo && tipoOracionMal(r.titulo) && r.tipo !== "web") avisoRef("aviso", "Título con mayúscula en cada palabra: en la lista va en tipo oración (solo la primera palabra y los nombres propios).", r.titulo.slice(0, 100));
    if (conFormato && p.cursivas) {
      if (r.tipo === "articulo") {
        const finRevista = r.iniFuente >= 0 ? r.iniFuente + (r.fuente.match(/^[^,]+,\s*\d+/)?.[0].length || 0) : -1;
        if (r.iniFuente >= 0 && cursivaEn(p, r.iniFuente, finRevista) < 0.5) avisoRef("aviso", "El nombre de la revista y el volumen van en cursiva.");
        if (cursivaEn(p, r.iniTitulo, r.finTitulo) > 0.6) avisoRef("aviso", "En un artículo el título no va en cursiva (solo la revista y el volumen).");
      } else if ((r.tipo === "libro" || r.tipo === "tesis") && r.iniTitulo >= 0 && cursivaEn(p, r.iniTitulo, r.finTitulo) < 0.5) {
        avisoRef("aviso", `El título ${r.tipo === "tesis" ? "de la tesis" : "del libro"} va en cursiva.`);
      } else if (r.tipo === "capitulo" && r.iniFuente >= 0 && cursivaEn(p, r.iniFuente, r.texto.length) < 0.05) {
        avisoRef("aviso", "En un capítulo, el título del libro va en cursiva.");
      }
    }
    if (r.grupo) {
      const s = r.autores[0].match(/^(.*?)\s*\[([^\]]+)\]$/);
      if (s) alias.set(plano(s[2]), s[1]);
    }
  }
  if (conFormato && referencias.length >= 2) {
    const sinFrancesa = referencias.filter((r) => !P[r.parrafo].francesa).length;
    if (sinFrancesa && sinFrancesa <= Math.min(3, referencias.length / 2)) for (const r of referencias.filter((x) => !P[x.parrafo].francesa)) aviso("aviso", "referencias", "Esta referencia no tiene sangría francesa.", r.texto.slice(0, 70), r.parrafo);
    if (sinFrancesa > referencias.length / 2) aviso("aviso", "referencias", `${sinFrancesa === referencias.length ? "Las referencias no tienen" : `${sinFrancesa} referencias no tienen`} sangría francesa.`, "En Word: selecciónalas → Párrafo → Especial: Francesa, 1,27 cm.", referencias.find((r) => !P[r.parrafo].francesa).parrafo);
  }
  // Orden alfabético
  for (let k = 1; k < referencias.length; k++) {
    const a = referencias[k - 1];
    const b = referencias[k];
    if (!a.anio || !b.anio) continue;
    const ca = claveOrden(a);
    const cb = claveOrden(b);
    const cmp = ca.localeCompare(cb, "es");
    if (cmp > 0 && !cb.startsWith(ca)) aviso("error", "referencias", `Fuera de orden alfabético: «${b.autoresTexto.slice(0, 50)}» va antes que «${a.autoresTexto.slice(0, 50)}».`, "La lista va en orden alfabético por el apellido del primer autor.", b.parrafo);
  }
  // Mismos autores y año sin a/b, y duplicadas
  const porClave = new Map();
  for (const r of referencias) {
    if (!r.anio) continue;
    const k = `${plano(r.autores.join("|"))}|${r.anio.base}`;
    if (!porClave.has(k)) porClave.set(k, []);
    porClave.get(k).push(r);
  }
  for (const grupo of porClave.values()) {
    if (grupo.length < 2) continue;
    const textos = new Set(grupo.map((r) => norm(r.texto)));
    if (textos.size < grupo.length) aviso("error", "referencias", `Referencia repetida: ${grupo[0].autoresTexto.slice(0, 50)} (${grupo[0].anioBruto}).`, "", grupo[1].parrafo);
    else if (grupo.some((r) => !r.anio.sufijo)) aviso("error", "referencias", `Dos obras de ${grupo[0].autoresTexto.slice(0, 50)} del mismo año: van con letra (${grupo[0].anio.base}a, ${grupo[0].anio.base}b).`, "Las letras se asignan por el título en orden alfabético, y se repiten igual en las citas.", grupo[0].parrafo);
  }
  // & o y en la lista
  const conectores = { amp: 0, y: 0 };
  for (const r of referencias) {
    if (r.autores.length < 2 || r.grupo) continue;
    if (/&/.test(r.autoresTexto)) conectores.amp++;
    else if (/,?\s(?:y|and)\s\p{Lu}/u.test(r.autoresTexto)) conectores.y++;
  }
  if (conectores.amp && conectores.y) aviso("aviso", "referencias", `La lista mezcla «&» (${conectores.amp}) e «y» (${conectores.y}) antes del último autor.`, "Elige uno y úsalo en todas. En inglés va «&»; muchas guías en español aceptan «y».");

  // Citas
  const citas = [];
  for (const i of cuerpo) citas.push(...extraerCitas(P[i], i));
  (doc.notas || []).forEach((p, j) => citas.push(...extraerCitas(p, j).map((c) => ({ ...c, zona: "nota", notaIndice: j }))));
  // Las siglas definidas en la primera cita: "(Organización Mundial de la Salud [OMS], 2020)"
  for (const c of citas) if (c.sigla) alias.set(plano(c.sigla), c.autoresTexto);
  const usosConector = { parenAmp: 0, parenY: 0 };
  let n = 0;
  for (const c of citas) {
    c.id = `c${++n}`;
    const { mejor, nombres, etAl } = emparejar(c, referencias, alias);
    if (!mejor && /^\p{Lu}{2,8}$/u.test(c.autoresTexto.trim())) {
      const iniciales = (t) => t.split(/\s+/).filter((w) => /^\p{Lu}/u.test(w)).map((w) => w[0]).join("");
      const g = referencias.find((r) => r.grupo && plano(iniciales(r.autores[0])) === plano(c.autoresTexto));
      if (g) c.siglaSinDefinir = g.autores[0];
    }
    const pa = partirAutoresCita(c.autoresTexto);
    c.nombres = nombres;
    c.etAl = etAl;
    const donde = c.zona === "nota" ? "nota" : "cuerpo";
    const avisoCita = (tipo, texto, detalle = "") => aviso(tipo, "citas", texto, detalle || extracto(c.zona === "nota" ? doc.notas[c.notaIndice].texto : P[c.parrafo].texto, c.ini, c.fin), c.zona === "nota" ? null : c.parrafo, c.ini, c.fin, donde);
    const citaTexto = `${c.autoresTexto}${c.etAl && !/et\.?\s*al/i.test(c.autoresTexto) ? "" : ""}, ${c.anioBruto}`;
    if (c.original && !mejor) { c.estado = "original"; continue; }
    if (!mejor && c.siglaSinDefinir) { c.estado = "sin-ref"; avisoCita("error", `Cita sin referencia: ${citaTexto}.`, `¿Es la sigla de «${c.siglaSinDefinir}»? Defínela la primera vez: (${c.siglaSinDefinir} [${c.autoresTexto}], ${c.anioBruto}).`); }
    else if (!mejor && c.tipo === "narrativa" && /^(en|desde|hasta|durante|hacia|in|since|until)$/i.test(c.palabraAntes || "") && nombres.length === 1) {
      c.estado = "dudosa"; avisoCita("aviso", `¿Es una cita? «${c.autoresTexto} (${c.anioBruto})» no está en la lista de referencias.`, "Si es un lugar o una fecha y no una cita, ignóralo.");
    }
    else if (!mejor) { c.estado = "sin-ref"; avisoCita("error", `Cita sin referencia: ${citaTexto}.`); }
    else if (!mejor.anioBase) {
      c.estado = "anio"; c.refId = mejor.ref.id;
      avisoCita("error", `El año no cuadra: citas ${c.autoresTexto} (${c.anioBruto}) y en la lista está ${mejor.ref.autores[0]} (${mejor.ref.anioBruto}).`);
    } else if (!mejor.mismoAnio) {
      c.estado = "letra"; c.refId = mejor.ref.id;
      avisoCita("error", `La letra del año no cuadra: ${c.autoresTexto} (${c.anioBruto}) frente a ${mejor.ref.anioBruto} en la lista.`);
    } else {
      c.estado = "ok"; c.refId = mejor.ref.id;
    }
    const ref = c.refId ? referencias.find((r) => r.id === c.refId) : null;
    if (ref) {
      ref.citas++;
      const nRef = ref.grupo ? 1 : ref.autores.length;
      if (!ref.grupo) {
        if (etAl && nRef <= 2) avisoCita("error", `«et al.» con ${nRef === 1 ? "un solo autor" : "dos autores"}: ${nRef === 1 ? `va solo «${ref.autores[0]}»` : `van los dos: «${ref.autores[0]} ${idioma === "en" && c.tipo === "narrativa" ? "and" : c.tipo === "parentetica" && idioma === "en" ? "&" : "y"} ${ref.autores[1]}»`}.`);
        else if (!etAl && nRef >= 3 && nombres.length >= 2) avisoCita("aviso", `Con tres autores o más va solo el primero y «et al.» desde la primera cita: ${ref.autores[0]} et al.`);
        else if (!etAl && nRef >= 3 && nombres.length === 1) avisoCita("error", `Falta «et al.»: la obra tiene ${nRef} autores (${ref.autores[0]} et al.).`);
        else if (!etAl && nRef === 2 && nombres.length === 1) avisoCita("error", `Falta el segundo autor: ${ref.autores[0]} ${c.tipo === "parentetica" && idioma === "en" ? "&" : "y"} ${ref.autores[1]}.`);
        else if (nRef === 2 && nombres.length === 2 && mejor.resto < 1) avisoCita("aviso", `El segundo autor no coincide con la lista (${ref.autores[1]}).`);
      }
    }
    if (pa.etAlBruto && pa.etAlBruto !== "et al." && !/^et al\.$/.test(pa.etAlBruto)) avisoCita("aviso", `Escribe «et al.» (en APA 7 no se usa «${pa.etAlBruto}»).`);
    if (pa.conector === "&" && c.tipo === "narrativa") avisoCita("aviso", "En una cita narrativa (fuera del paréntesis) va «y», no «&».");
    if (c.tipo === "parentetica" && nombres.length === 2) { if (pa.conector === "&") usosConector.parenAmp++; else if (pa.conector) usosConector.parenY++; }
    if (c.sinComa && c.tipo === "parentetica") avisoCita("aviso", "Falta la coma entre el autor y el año: (Pérez, 2020).");
    if (/\b(p[áa]g?s?\.|pg\.)\s*\d/i.test(c.localizador)) avisoCita("aviso", "La página se escribe «p. 12» (una) o «pp. 12–14» (varias).");
    else if (/\bpp?\.\d/.test(c.localizador)) avisoCita("idea", "Deja un espacio después de «p.»: p. 12.");
    if (/^(s\.\s?f\.)$/i.test(c.anioBruto.replace(/\s/g, "")) && idioma === "en") avisoCita("idea", "En inglés se escribe «n.d.» en vez de «s.f.».");
  }
  if (usosConector.parenAmp && usosConector.parenY) aviso("idea", "citas", `Dentro del paréntesis usas «&» ${usosConector.parenAmp} ${usosConector.parenAmp === 1 ? "vez" : "veces"} e «y» ${usosConector.parenY}.`, "Elige uno para todo el trabajo (en inglés, «&»; en español, «y» o «&» según tu guía).");
  // Orden alfabético dentro de un mismo paréntesis
  const porParen = new Map();
  for (const c of citas) if (c.tipo === "parentetica" && c.variasEnParen > 1) {
    const k = `${c.zona}|${c.parrafo}|${c.grupoParen[0]}`;
    if (!porParen.has(k)) porParen.set(k, []);
    porParen.get(k).push(c);
  }
  for (const grupo of porParen.values()) {
    const unicos = [];
    for (const c of grupo) if (!unicos.length || norm(unicos[unicos.length - 1].autoresTexto) !== norm(c.autoresTexto)) unicos.push(c);
    for (let k = 1; k < unicos.length; k++) {
      if (unicos[k].prefijo) break;
      if (norm(unicos[k - 1].nombres?.[0] || unicos[k - 1].autoresTexto).localeCompare(norm(unicos[k].nombres?.[0] || unicos[k].autoresTexto), "es") > 0) {
        const c = unicos[k];
        aviso("aviso", "citas", "Varias citas en un paréntesis van en orden alfabético, separadas por punto y coma.", extracto(c.zona === "nota" ? doc.notas[c.notaIndice].texto : P[c.parrafo].texto, c.grupoParen[0], c.grupoParen[1], 20), c.zona === "nota" ? null : c.parrafo, c.grupoParen[0], c.grupoParen[1]);
        break;
      }
    }
  }
  // Citas textuales sin página
  for (const i of cuerpo) {
    const t = P[i].texto;
    for (const m of t.matchAll(/[“"«]([^”"»]{12,})[”"»]/g)) {
      const palabras = m[1].trim().split(/\s+/).length;
      if (palabras < 4) continue;
      const finCita = m.index + m[0].length;
      const despues = citas.find((c) => c.zona !== "nota" && c.parrafo === i && c.ini >= finCita - 1 && c.ini - finCita < 25);
      const antes = citas.filter((c) => c.zona !== "nota" && c.parrafo === i && c.tipo === "narrativa" && c.fin <= m.index && m.index - c.fin < 120).pop();
      const cita = despues || antes;
      const conPagina = (c) => c && /\b(pp?\.|p[áa]rr?\.|para\.|cap\.|min\.|\d{1,2}:\d{2})/i.test(c.localizador);
      const localizadorDespues = t.slice(finCita, finCita + 25).match(/^\s*\((pp?\.|p[áa]rr?\.|para\.)/i);
      if (palabras >= 40) aviso("aviso", "citas", `Cita textual de ${palabras} palabras: desde 40 va en bloque aparte, con sangría y sin comillas.`, extracto(t, m.index, finCita, 0).slice(0, 140), i, m.index, finCita);
      if (!cita && !localizadorDespues) continue;
      if (!conPagina(cita) && !localizadorDespues) aviso("aviso", "citas", "Cita textual sin página (o párrafo).", extracto(t, m.index, finCita, 10).slice(0, 160), i, m.index, finCita);
    }
  }
  // Referencias que nadie cita
  for (const r of referencias) if (r.anio && !r.citas) aviso("error", "referencias", `Referencia sin citar en el texto: ${r.autoresTexto.slice(0, 60)} (${r.anioBruto}).`, "Toda referencia de la lista tiene que aparecer citada, y al revés.", r.parrafo);

  const etiquetas = revisarTablasYFiguras(doc, cuerpo, aviso, conFormato);
  const nTitulos = revisarTitulos(doc, cuerpo, rango, aviso, conFormato);
  const palabras = cuerpo.reduce((s, i) => s + (P[i].texto.match(/\p{L}+/gu) || []).length, 0);

  const orden = { error: 0, aviso: 1, idea: 2 };
  avisos.sort((a, b) => orden[a.tipo] - orden[b.tipo] || (a.parrafo ?? 1e9) - (b.parrafo ?? 1e9));
  return {
    version: VERSION_REVISOR,
    idioma,
    rango,
    citas,
    referencias,
    etiquetas,
    avisos,
    cifras: {
      palabras,
      citas: citas.length,
      referencias: referencias.length,
      tablas: etiquetas.filter((e) => e.tipo === "tabla").length,
      figuras: etiquetas.filter((e) => e.tipo === "figura").length,
      titulos: nTitulos,
      errores: avisos.filter((a) => a.tipo === "error").length,
      revisar: avisos.filter((a) => a.tipo === "aviso").length,
      ideas: avisos.filter((a) => a.tipo === "idea").length,
      sinRef: citas.filter((c) => !["ok", "original", "dudosa"].includes(c.estado)).length,
      sinCitar: referencias.filter((r) => r.anio && !r.citas).length,
    },
    textos: ES_EN[idioma],
  };
}

// Informe en texto plano (para copiar o descargar).
export function informeTexto(inf, nombreArchivo = "") {
  const lineas = [];
  lineas.push(`Revisión APA 7${nombreArchivo ? ` · ${nombreArchivo}` : ""}`);
  lineas.push(`${inf.cifras.citas} citas · ${inf.cifras.referencias} referencias · ${inf.cifras.tablas} tablas · ${inf.cifras.figuras} figuras · ${inf.cifras.palabras} palabras`);
  lineas.push(`${inf.cifras.errores} para corregir · ${inf.cifras.revisar} para revisar · ${inf.cifras.ideas} ideas`);
  const nombres = { error: "PARA CORREGIR", aviso: "PARA REVISAR", idea: "IDEAS" };
  for (const t of ["error", "aviso", "idea"]) {
    const l = inf.avisos.filter((a) => a.tipo === t);
    if (!l.length) continue;
    lineas.push("", nombres[t]);
    for (const a of l) lineas.push(`- ${a.texto}${a.detalle ? `\n    ${a.detalle}` : ""}`);
  }
  return lineas.join("\n");
}

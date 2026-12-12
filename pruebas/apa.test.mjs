import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { desdeTexto, leerDocx } from "../js/docx.js";
import { analizar, partirReferencia, partirAutoresCita, extraerCitas, tipoOracionMal } from "../js/apa.js";

const doc = (cuerpo, refs) => desdeTexto(`${cuerpo}\n\nReferencias\n${refs.join("\n")}`);
const textos = (inf, tipo) => inf.avisos.filter((a) => !tipo || a.tipo === tipo).map((a) => a.texto);
const citasDe = (t) => extraerCitas({ texto: t, zona: "cuerpo" }, 0);

test("lee citas parentéticas y narrativas", () => {
  const c = citasDe("Según Pérez y Ruiz (2020, p. 4), esto pasa (García et al., 2019; véase López, 2018a, 2018b).");
  assert.deepEqual(c.map((x) => [x.tipo, x.autoresTexto, x.anioBruto]), [
    ["narrativa", "Pérez y Ruiz", "2020"],
    ["parentetica", "García et al.", "2019"],
    ["parentetica", "López", "2018a"],
    ["parentetica", "López", "2018b"],
  ]);
  assert.equal(c[0].localizador, "p. 4");
});

test("no confunde paréntesis que no son citas", () => {
  assert.equal(citasDe("La muestra (n = 2020) fue grande (p < .05) y se ve en la (Tabla 2).").length, 0);
  assert.equal(citasDe("Esto ocurrió en el año (2020) en Bogotá.").length, 0);
  assert.equal(citasDe("Se aplicó entre 2019 y 2020 (véase el anexo).").length, 0);
});

test("parte autores de la cita", () => {
  assert.deepEqual(partirAutoresCita("Main & Solomon").nombres, ["Main", "Solomon"]);
  assert.deepEqual(partirAutoresCita("Fonagy, Gergely y Jurist").nombres, ["Fonagy", "Gergely", "Jurist"]);
  const e = partirAutoresCita("García et. al.");
  assert.equal(e.etAl, true);
  assert.equal(e.etAlBruto, "et. al.");
});

test("parte una referencia de artículo", () => {
  const r = partirReferencia("García-Pérez, L., de la Torre, M., & Díaz, R. (2019). Regulación emocional en adolescentes. Revista Colombiana de Psicología, 28(2), 33–50. https://doi.org/10.1/abc");
  assert.deepEqual(r.autores, ["García-Pérez", "de la Torre", "Díaz"]);
  assert.equal(r.anio.base, "2019");
  assert.equal(r.tipo, "articulo");
  assert.equal(r.titulo, "Regulación emocional en adolescentes.");
});

test("autor corporativo y sin fecha", () => {
  const r = partirReferencia("American Psychological Association. (s.f.). APA style. https://apastyle.apa.org");
  assert.equal(r.grupo, true);
  assert.equal(r.autores[0], "American Psychological Association");
  assert.equal(r.anio.base, "sf");
});

test("cita sin referencia y referencia sin citar", () => {
  const inf = analizar(doc("Como dice Smith (2018), pasa.", ["Jones, A. (2017). Un libro. Editorial."]));
  assert.ok(textos(inf).some((t) => t.startsWith("Cita sin referencia: Smith")));
  assert.ok(textos(inf).some((t) => t.startsWith("Referencia sin citar en el texto: Jones")));
});

test("et al. bien y mal usado", () => {
  const refs = ["Ana, B., Cruz, D., & Eme, F. (2020). Título del libro. Editorial.", "Dos, A., & Tres, B. (2019). Otro título. Editorial."];
  const bien = analizar(doc("Lo dicen Ana et al. (2020) y (Dos & Tres, 2019).", refs));
  assert.equal(bien.cifras.errores, 0, textos(bien, "error").join(" / "));
  const mal = analizar(doc("Lo dicen (Ana, 2020) y Dos et al. (2019).", refs));
  assert.ok(textos(mal).some((t) => t.startsWith("Falta «et al.»")));
  assert.ok(textos(mal).some((t) => t.startsWith("«et al.» con dos autores")));
});

test("año y letra que no cuadran", () => {
  const refs = ["Gross, J. J. (2015a). A. Editorial.", "Gross, J. J. (2015b). B. Editorial."];
  const inf = analizar(doc("Ver (Gross, 2014) y (Gross, 2015c) y (Gross, 2015a) y (Gross, 2015b).", refs));
  assert.ok(textos(inf).some((t) => t.startsWith("El año no cuadra")));
  assert.ok(textos(inf).some((t) => t.startsWith("La letra del año no cuadra")));
});

test("mismo autor y año sin letra", () => {
  const inf = analizar(doc("(Gross, 2015)", ["Gross, J. J. (2015). A. Editorial.", "Gross, J. J. (2015). B. Editorial."]));
  assert.ok(textos(inf).some((t) => t.includes("van con letra")));
});

test("siglas de autores corporativos", () => {
  const inf = analizar(doc("La Organización Mundial de la Salud [OMS] (2020) lo dice, y luego (OMS, 2020).", ["Organización Mundial de la Salud. (2020). Informe. OMS."]));
  assert.equal(inf.citas.filter((c) => c.estado === "ok").length, 2);
  assert.equal(inf.cifras.errores, 0, textos(inf, "error").join(" / "));
});

test("orden alfabético de la lista", () => {
  const inf = analizar(doc("(Zeta, 2010; Alfa, 2011)", ["Zeta, C. (2010). Z. Editorial.", "Alfa, B. (2011). A. Editorial."]));
  assert.ok(textos(inf).some((t) => t.startsWith("Fuera de orden alfabético")));
  assert.ok(textos(inf).some((t) => t.startsWith("Varias citas en un paréntesis")));
});

test("título en mayúscula de cada palabra", () => {
  assert.equal(tipoOracionMal("The Development Of Emotional Regulation In Children."), true);
  assert.equal(tipoOracionMal("Emotion regulation: Current status and future prospects."), false);
});

test("tablas y figuras", () => {
  const d = desdeTexto("Como muestra la tabla 1 y la Figura 2.\nTabla 1\nMedias\nTabla 3\nOtra\nFigura 1\nUna figura\n\nReferencias\nA, B. (2000). C. D.");
  const inf = analizar(d);
  const t = textos(inf);
  assert.ok(t.some((x) => x.startsWith("La numeración salta")));
  assert.ok(t.some((x) => x.includes("en minúscula")));
  assert.ok(t.some((x) => x.startsWith("El texto menciona la Figura 2")));
  assert.ok(t.some((x) => x.startsWith("Figura 1 no se menciona")));
});

test("cita textual sin página", () => {
  const inf = analizar(doc("La regulación \"es una habilidad que se aprende con los años\" (Gross, 2015).", ["Gross, J. J. (2015). A. Editorial."]));
  assert.ok(textos(inf).some((t) => t.startsWith("Cita textual sin página")));
  const ok = analizar(doc("La regulación \"es una habilidad que se aprende con los años\" (Gross, 2015, p. 3).", ["Gross, J. J. (2015). A. Editorial."]));
  assert.ok(!textos(ok).some((t) => t.startsWith("Cita textual sin página")));
});

test("Word de muestra con errores a propósito", async () => {
  const d = await leerDocx(readFileSync(new URL("./muestras/entrega.docx", import.meta.url)));
  const inf = analizar(d);
  assert.equal(inf.rango.titulo, 16);
  assert.equal(inf.referencias.length, 11);
  const t = textos(inf);
  for (const esperado of ["El año no cuadra: citas Pérez y Ruiz", "Cita sin referencia: Smith", "Referencia sin citar en el texto: Olvidado", "El título «Método» salta", "El DOI va como enlace", "El título del libro va en cursiva", "Esta referencia no tiene sangría francesa"]) {
    assert.ok(t.some((x) => x.startsWith(esperado)), `falta: ${esperado}`);
  }
});

test("ignora el código de campos de Zotero y lee su resultado", async () => {
  const { abrirZip } = await import("../js/docx.js");
  assert.ok(abrirZip);
  const d = await leerDocx(readFileSync(new URL("./muestras/zotero.docx", import.meta.url)));
  assert.equal(d.parrafos[0].texto, "Esto se sabe (Pérez, 2020).");
});

test("cita secundaria: la fuente original no pide referencia", () => {
  const inf = analizar(doc("Esto se sabe (Beck, 1976, como se citó en Clark & Beck, 2010).", ["Clark, D. A., & Beck, A. T. (2010). Cognitive therapy of anxiety disorders. Guilford Press."]));
  assert.equal(inf.cifras.errores, 0, textos(inf, "error").join(" / "));
  assert.equal(inf.citas.find((c) => c.autoresTexto === "Clark & Beck").estado, "ok");
});

test("sigla sin definir sugiere el autor corporativo", () => {
  const inf = analizar(doc("Según el manual (APA, 2013).", ["American Psychiatric Association. (2013). Diagnostic and statistical manual of mental disorders (5th ed.). American Psychiatric Publishing."]));
  const a = inf.avisos.find((x) => x.texto.startsWith("Cita sin referencia: APA"));
  assert.ok(a && a.detalle.includes("American Psychiatric Association"));
});

test("un lugar con año no es un error seguro", () => {
  const inf = analizar(doc("El estudio se hizo en Bogotá (2019) con jóvenes (Ruiz, 2020).", ["Ruiz, A. (2020). Libro. Editorial."]));
  assert.equal(inf.cifras.errores, 0, textos(inf, "error").join(" / "));
  assert.ok(textos(inf, "aviso").some((t) => t.startsWith("¿Es una cita?")));
});

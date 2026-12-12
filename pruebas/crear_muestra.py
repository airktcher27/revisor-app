# Crea pruebas/muestras/entrega.docx: un trabajo con errores APA a propósito.
import sys
from docx import Document
from docx.shared import Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
d = Document()
d.add_heading("Apego y regulación emocional", level=1)
d.add_paragraph("Según Bowlby (1969), el apego organiza la conducta. Otros estudios lo confirman (Ainsworth et al., 1978; Main & Solomon, 1990).")
d.add_paragraph("Pérez y Ruiz (2020) hallaron efectos medianos (Gross, 2015, pág. 12). Como dice Gross (2015), \"la regulación emocional es un proceso dinámico y flexible\" (p. 4).")
d.add_paragraph("El modelo fue revisado (Gross 2014). La Organización Mundial de la Salud [OMS] (2020) estima la prevalencia; después (OMS, 2020) lo repite.")
d.add_heading("Método", level=3)
d.add_paragraph("Los resultados aparecen en la tabla 1 y en la Figura 3. La regulación \"es una habilidad que se aprende\" (Gross, 2015).")
d.add_paragraph("Fonagy, Gergely y Jurist (2002) y García et. al. (2019) coinciden; también Smith (2018) y (Zeta, 2010; Alfa, 2011).")
p = d.add_paragraph(); r = p.add_run("Tabla 1"); r.bold = True
p = d.add_paragraph(); r = p.add_run("Medias por grupo"); r.italic = True
t = d.add_table(rows=2, cols=2); t.cell(0,0).text="Grupo"; t.cell(0,1).text="M"
p = d.add_paragraph(); r = p.add_run("Tabla 3"); r.bold = True
d.add_paragraph("Datos sin título en cursiva")
d.add_page_break()
h = d.add_paragraph(); h.alignment = WD_ALIGN_PARAGRAPH.CENTER; r = h.add_run("Referencias"); r.bold = True
def ref(partes, francesa=True):
    p = d.add_paragraph()
    for texto, cursiva in partes:
        r = p.add_run(texto); r.italic = cursiva
    if francesa:
        p.paragraph_format.left_indent = Cm(1.27); p.paragraph_format.first_line_indent = Cm(-1.27)
ref([("Ainsworth, M. D. S., Blehar, M. C., Waters, E., & Wall, S. (1978). ", False), ("Patterns of attachment: A psychological study of the strange situation", True), (". Erlbaum.", False)])
ref([("Bowlby, J. (1969). Attachment and Loss. Basic Books.", False)])
ref([("Gross, J. J. (2015). Emotion regulation: Current status and future prospects. ", False), ("Psychological Inquiry, 26", True), ("(1), 1-26. doi:10.1080/1047840X.2014.940781", False)])
ref([("Fonagy, P., Gergely, G., Jurist, E. L., & Target, M. (2002). ", False), ("Affect regulation, mentalization, and the development of the self", True), (". Other Press.", False)])
ref([("García, L., López, M., y Díaz, R. (2019). Regulación emocional en adolescentes. ", False), ("Revista Colombiana de Psicología, 28", True), ("(2), 33–50. https://doi.org/10.15446/rcp.v28n2.70000", False)])
ref([("Main, M., & Solomon, J. (1990). Procedures for identifying infants as disorganized. En M. T. Greenberg (Ed.), ", False), ("Attachment in the preschool years", True), (" (pp. 121–160). University of Chicago Press.", False)])
ref([("Organización Mundial de la Salud. (2020). ", False), ("Informe mundial sobre salud mental", True), (". OMS.", False)])
ref([("Pérez, J., & Ruiz, A. (2021). Efectos del mindfulness. ", False), ("Psicología y Salud, 31", True), ("(1), 10–20.", False)])
ref([("Alfa, B. (2011). ", False), ("Libro alfa", True), (". Editorial.", False)])
ref([("Zeta, C. (2010). ", False), ("Libro zeta", True), (". Editorial.", False)], francesa=False)
ref([("Olvidado, P. (2005). ", False), ("Nadie me cita", True), (". Editorial.", False)])
d.save(sys.argv[1])

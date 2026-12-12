# Crea pruebas/muestras/zotero.docx: una cita de Zotero como campo (instrucción JSON + resultado).
import sys
from docx import Document
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
d = Document()
p = d.add_paragraph("Esto se sabe ")
def fld(tipo):
    r = OxmlElement("w:r"); f = OxmlElement("w:fldChar"); f.set(qn("w:fldCharType"), tipo); r.append(f); p._p.append(r)
fld("begin")
r = OxmlElement("w:r"); it = OxmlElement("w:instrText"); it.text = ' ADDIN ZOTERO_ITEM CSL_CITATION {"citationItems":[{"id":1,"title":"(Falso, 1999)"}]} '; r.append(it); p._p.append(r)
fld("separate")
p.add_run("(Pérez, 2020)")
fld("end")
p.add_run(".")
d.save(sys.argv[1])

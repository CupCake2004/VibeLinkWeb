"""Apply the supplied PDF's blue visual language to the existing Word document.

Only presentation changes: paragraphs and identifiers come from the last DOCX.
The source document and application code are never modified.
"""
from collections import Counter
from copy import deepcopy
from pathlib import Path
import json
import re
import sys

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.table import Table
from docx.text.paragraph import Paragraph

sys.stdout.reconfigure(encoding='utf-8')
OUT = Path(__file__).resolve().parent
SOURCE = OUT.parent/'licenta-document-revizuit-20261011/Documentatie_VibeLink_revizuita.docx'
TARGET = OUT/'Documentatie_VibeLink_design_albastru.docx'
DOC = Document(SOURCE)
BLUE = '3D7DFA'
HEADER = '2F6FCD'
DARK = '202B3B'
PALE = 'F3F7FD'
BORDER = 'D9D9D9'
WIDTH = 17.2
LEVELS = {'U':'Ușor (U)', 'M':'Mediu (M)', 'G':'Greu (G)'}
REQ = re.compile(r'^(VBL-\S+)\s+\[([UMG])\]\s+(.*)$', re.S)
LABELS = {'Rezultat:', 'Firebase:', 'Fișiere principale:', 'Elemente ale paginii:',
          'Comenzi și câmpuri:', 'Apeluri Firebase:', 'Colecții folosite:',
          'Evenimente:', 'Preferințe păstrate local:', 'Importuri:'}
PROOF = {'requirements': [], 'source_paragraphs_preserved': 0, 'source_tables_preserved': 0}
EXPECTED_TEXT = []


def rgb(color):
    return RGBColor.from_string(color)


def set_font(font, name, size, color=None, bold=None):
    font.name = name
    font.size = Pt(size)
    if color:
        font.color.rgb = rgb(color)
    if bold is not None:
        font.bold = bold
    font.underline = False


def plain(value):
    return re.sub(r'\s+', ' ', str(value)).strip()


def get_blocks(document):
    for child in document.element.body:
        if child.tag == qn('w:p'):
            yield Paragraph(child, document)
        elif child.tag == qn('w:tbl'):
            yield Table(child, document)


def remove(block):
    element = block._p if isinstance(block, Paragraph) else block._tbl
    element.getparent().remove(element)


def before_table(anchor, columns):
    grid = DOC.add_table(rows=1, cols=columns)
    anchor._p.addprevious(grid._tbl)
    return grid


def border_paragraph(paragraph, left=False):
    pr = paragraph._p.get_or_add_pPr()
    for element in pr.findall(qn('w:pBdr')):
        pr.remove(element)
    if left:
        border = OxmlElement('w:pBdr')
        line = OxmlElement('w:left')
        for key, value in {'val':'single', 'sz':'18', 'color':BLUE, 'space':'8'}.items():
            line.set(qn('w:'+key), value)
        border.append(line)
        pr.append(border)


def set_cell_shading(cell, color):
    pr = cell._tc.get_or_add_tcPr()
    for node in pr.findall(qn('w:shd')):
        pr.remove(node)
    node = OxmlElement('w:shd')
    node.set(qn('w:fill'), color)
    node.set(qn('w:val'), 'clear')
    pr.append(node)


def format_table(grid, widths=None, mode='data'):
    if widths is None:
        widths = [WIDTH/len(grid.columns)]*len(grid.columns)
    grid.autofit = False
    grid.alignment = WD_TABLE_ALIGNMENT.CENTER
    pr = grid._tbl.tblPr
    for name in ('tblBorders', 'tblCellMar', 'tblInd'):
        for node in pr.findall(qn('w:'+name)):
            pr.remove(node)
    for col, value in zip(grid.columns, widths):
        col.width = Cm(value)
    tw = pr.find(qn('w:tblW'))
    tw.set(qn('w:type'), 'dxa')
    tw.set(qn('w:w'), str(round(Cm(sum(widths)).twips)))
    borders = OxmlElement('w:tblBorders')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        node = OxmlElement('w:'+edge)
        for key, value in {'val':'single', 'sz':'4', 'color':BORDER}.items():
            node.set(qn('w:'+key), value)
        borders.append(node)
    pr.append(borders)
    first = grid.rows[0]._tr.get_or_add_trPr()
    for node in first.findall(qn('w:tblHeader')):
        first.remove(node)
    if mode != 'metadata':
        first.append(OxmlElement('w:tblHeader'))
    seen_cells = set()
    for rid, row in enumerate(grid.rows):
        rp = row._tr.get_or_add_trPr()
        for tag in ('trHeight', 'cantSplit'):
            for node in rp.findall(qn('w:'+tag)):
                rp.remove(node)
        # Small records remain intact. Long narrative records may continue.
        if max((len(c.text) for c in row.cells), default=0) < 1300:
            rp.append(OxmlElement('w:cantSplit'))
        for cid, cell in enumerate(row.cells):
            if cell._tc in seen_cells:
                continue
            seen_cells.add(cell._tc)
            span = cell._tc.get_or_add_tcPr().find(qn('w:gridSpan'))
            count = int(span.get(qn('w:val'))) if span is not None else 1
            cell.width = Cm(sum(widths[cid:cid+count]))
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            cp = cell._tc.get_or_add_tcPr()
            for node in cp.findall(qn('w:tcMar')):
                cp.remove(node)
            margins = OxmlElement('w:tcMar')
            for edge, value in [('top','80'), ('bottom','80'), ('left','115'), ('right','115')]:
                node = OxmlElement('w:'+edge)
                node.set(qn('w:w'), value)
                node.set(qn('w:type'), 'dxa')
                margins.append(node)
            cp.append(margins)
            is_header = rid == 0 and mode != 'metadata'
            fill = HEADER if is_header else (PALE if rid % 2 == 0 else 'FFFFFF')
            if mode == 'metadata':
                fill = 'EAF2FF' if cid == 0 else 'F7F9FC'
            set_cell_shading(cell, fill)
            for para in cell.paragraphs:
                para.style = 'Table Text'
                para.paragraph_format.left_indent = Cm(0)
                para.paragraph_format.first_line_indent = Cm(0)
                para.paragraph_format.space_before = Pt(0)
                para.paragraph_format.space_after = Pt(1)
                para.paragraph_format.line_spacing = 1.1
                para.paragraph_format.keep_with_next = is_header
                para.paragraph_format.keep_together = True
                para.paragraph_format.widow_control = True
                para.alignment = WD_ALIGN_PARAGRAPH.LEFT
                for run in para.runs:
                    set_font(run.font, 'Arial' if is_header else 'Times New Roman',
                             10 if is_header else 10.5, 'FFFFFF' if is_header else DARK,
                             True if is_header else None)
                    if mode == 'metadata' and cid == 0:
                        set_font(run.font, 'Arial', 10, HEADER, True)
                if mode == 'requirements' and rid > 0:
                    if cid == 0:
                        for run in para.runs:
                            set_font(run.font, 'Arial', 8.5, HEADER, True)
                    elif cid == 1:
                        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        for run in para.runs:
                            set_font(run.font, 'Arial', 9, HEADER, True)
                if mode == 'backend' and cid == 3:
                    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    for run in para.runs:
                        set_font(run.font, 'Arial', 9, HEADER if rid else 'FFFFFF', True)


def append_space_after(grid):
    node = OxmlElement('w:p')
    grid._tbl.addnext(node)
    spacer = Paragraph(node, DOC)
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(5)
    spacer.add_run().font.size = Pt(5)


def slice_runs(source, destination, start=0, strip_bullet=False):
    destination.clear()
    skip = start
    if strip_bullet:
        skip = len(source.text)-len(source.text.lstrip('• '))
    pos = 0
    for original in source.runs:
        end = pos+len(original.text)
        if end > skip:
            value = original.text[max(0, skip-pos):]
            if value:
                run = destination.add_run(value)
                run.bold = original.bold
                run.italic = original.italic
        pos = end
    if not destination.text:
        destination.add_run(source.text[skip:])


def requirements_table(paragraphs):
    grid = before_table(paragraphs[0], 3)
    for cell, value in zip(grid.rows[0].cells, ('Cod', 'Dificultate', 'Cerință')):
        cell.text = value
    for original in paragraphs:
        match = REQ.match(original.text)
        cells = grid.add_row().cells
        cells[0].text = match[1]
        cells[1].text = LEVELS[match[2]]
        slice_runs(original, cells[2].paragraphs[0], match.start(3))
        PROOF['requirements'].append({'id': match[1], 'level': match[2], 'text': plain(match[3])})
        EXPECTED_TEXT.append(plain(match[3]))
        remove(original)
    format_table(grid, [3.2, 2.3, 11.7], 'requirements')
    append_space_after(grid)


def names_table(anchor, label, values, numbered=False, toc=False):
    if numbered or toc:
        grid = before_table(anchor, 2 if numbered else 3)
        headers = ('Nr', label) if numbered else ('Capitol', 'Secțiune', 'Pagina')
        for cell, value in zip(grid.rows[0].cells, headers):
            cell.text = value
        for n, value in enumerate(values, 1):
            cells = grid.add_row().cells
            cells[0].text = str(n)
            cells[1].text = value
            if toc:
                cells[2].text = ''
                fld = OxmlElement('w:fldSimple')
                fld.set(qn('w:instr'), f'PAGEREF chapter_{n} \\h')
                cells[2].paragraphs[0]._p.append(fld)
                cells[2].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        format_table(grid, [1.4, WIDTH-1.4] if numbered else [1.9, 13.5, 1.8])
        for row in grid.rows[1:]:
            row.cells[0].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
    else:
        # A balanced two-column list keeps one technical item in each cell.
        split = (len(values)+1)//2
        columns = 1 if len(values) == 1 else 2
        grid = before_table(anchor, columns)
        if columns == 2:
            grid.rows[0].cells[0].merge(grid.rows[0].cells[1])
        grid.rows[0].cells[0].text = label
        for n in range(split if columns == 2 else 1):
            cells = grid.add_row().cells
            cells[0].text = values[n]
            if columns == 2 and n+split < len(values):
                cells[1].text = values[n+split]
        format_table(grid, [WIDTH/columns]*columns)
    append_space_after(grid)
    return grid


def metadata_table(anchor, rows):
    grid = before_table(anchor, 2)
    for n, (label, values) in enumerate(rows):
        row = grid.rows[0] if n == 0 else grid.add_row()
        row.cells[0].text = label.rstrip(':')
        cell = row.cells[1]
        cell.text = values[0] if values else ''
        for value in values[1:]:
            cell.add_paragraph(value)
    format_table(grid, [3.2, 14.0], 'metadata')
    append_space_after(grid)


def bookmark(paragraph, n):
    start = OxmlElement('w:bookmarkStart')
    start.set(qn('w:id'), str(500+n))
    start.set(qn('w:name'), f'chapter_{n}')
    end = OxmlElement('w:bookmarkEnd')
    end.set(qn('w:id'), str(500+n))
    paragraph._p.insert(0, start)
    paragraph._p.append(end)


# The visual hierarchy follows the supplied reference: black title, blue sections,
# pale surfaces, sans-serif headings and serif explanations.
for name in ('Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'Heading 3',
             'Inventory', 'Reference', 'Table Text', 'List Bullet', 'List Number'):
    style = DOC.styles[name]
    style.paragraph_format.widow_control = True
    style.font.underline = False
    fonts = style._element.get_or_add_rPr().get_or_add_rFonts()
    for key in ('asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme'):
        fonts.attrib.pop(qn('w:'+key), None)
    for node in style._element.xpath('./w:pPr/w:pBdr'):
        node.getparent().remove(node)

set_font(DOC.styles['Normal'].font, 'Times New Roman', 11, DARK)
DOC.styles['Normal'].paragraph_format.line_spacing = 1.12
DOC.styles['Normal'].paragraph_format.space_after = Pt(6)
set_font(DOC.styles['Title'].font, 'Arial', 23, DARK, True)
DOC.styles['Title'].paragraph_format.space_after = Pt(10)
set_font(DOC.styles['Subtitle'].font, 'Arial', 11, '60728B', False)
for name, size in [('Heading 1',17), ('Heading 2',13.5), ('Heading 3',11.5)]:
    style = DOC.styles[name]
    set_font(style.font, 'Arial', size, BLUE, True)
    style.paragraph_format.space_before = Pt(12)
    style.paragraph_format.space_after = Pt(7)
    style.paragraph_format.keep_with_next = True
    style.paragraph_format.keep_together = True
for name in ('Inventory', 'Reference', 'Table Text'):
    set_font(DOC.styles[name].font, 'Times New Roman', 10.5, DARK)
    DOC.styles[name].paragraph_format.space_after = Pt(4)
    DOC.styles[name].paragraph_format.line_spacing = 1.1

original_blocks = list(get_blocks(DOC))
chapter = 0
i = 0
while i < len(original_blocks):
    block = original_blocks[i]
    if isinstance(block, Table):
        texts = [cell.text for row in block.rows for cell in row.cells]
        EXPECTED_TEXT.extend(plain(t) for t in texts if t.strip())
        heads = [c.text for c in block.rows[0].cells]
        mode = 'backend' if heads == ['Operație','Rol','Declanșare','Nivel'] else 'data'
        widths = [5.6,6.5,3.1,2.0] if mode == 'backend' else None
        if mode == 'backend':
            block.rows[0].cells[3].text = 'Dificultate'
            for row in block.rows[1:]:
                row.cells[3].text = LEVELS.get(row.cells[3].text, row.cells[3].text)
        elif heads == ['Cod','Dificultate','Descriere']:
            widths = [1.2,2.9,13.1]
        elif heads == ['Domeniu','Date folosite','Ecrane și funcționalități']:
            widths = [2.7,8.5,6.0]
        elif heads == ['Colecție','Câmpuri și ordine','Domeniu']:
            widths = [4.1,9.9,3.2]
        elif heads == ['Colecție','Câmp','Configurare']:
            widths = [5.3,3.3,8.6]
        format_table(block, widths, mode)
        PROOF['source_tables_preserved'] += 1
        i += 1
        continue
    value = block.text
    if REQ.match(value):
        end = i
        while end < len(original_blocks) and isinstance(original_blocks[end], Paragraph) and REQ.match(original_blocks[end].text):
            end += 1
        requirements_table(original_blocks[i:end])
        i = end
        continue
    if value.startswith(('Scop:', 'De finalizat:')):
        rows = []
        end = i
        while end < len(original_blocks):
            item = original_blocks[end]
            if not isinstance(item, Paragraph) or not item.text.startswith(('Scop:', 'De finalizat:')):
                break
            label, description = item.text.split(':',1)
            rows.append((label, [description.strip()]))
            EXPECTED_TEXT.append(plain(description))
            end += 1
        metadata_table(block, rows)
        for item in original_blocks[i:end]:
            remove(item)
        i = end
        continue
    if value in LABELS and block.style.name in ('Reference', 'Inventory'):
        end = i
        rows = []
        all_removed = []
        while end < len(original_blocks):
            label = original_blocks[end]
            if not isinstance(label, Paragraph) or label.text not in LABELS:
                break
            if rows and chapter == 6:
                break
            all_removed.append(label)
            end += 1
            values = []
            while end < len(original_blocks):
                item = original_blocks[end]
                if not isinstance(item, Paragraph) or not item.text.startswith('• '):
                    break
                values.append(item.text[2:])
                EXPECTED_TEXT.append(plain(item.text[2:]))
                all_removed.append(item)
                end += 1
            rows.append((label.text.rstrip(':'), values))
        if chapter < 6:
            metadata_table(block, rows)
        else:
            names_table(block, rows[0][0], rows[0][1])
        for item in all_removed:
            remove(item)
        i = end
        continue
    if block.style.name == 'List Bullet':
        end = i
        items = []
        while end < len(original_blocks):
            item = original_blocks[end]
            if not isinstance(item, Paragraph) or item.style.name != 'List Bullet' or REQ.match(item.text):
                break
            items.append(item.text)
            EXPECTED_TEXT.append(plain(item.text))
            end += 1
        previous = original_blocks[i-1].text if i else ''
        names_table(block, 'Titlu' if 'Titluri propuse' in previous else 'Lucrare', items,
                    numbered=previous!='Cuprins', toc=previous=='Cuprins')
        for item in original_blocks[i:end]:
            remove(item)
        i = end
        continue
    if chapter == 6 and re.match(r'^\S+\s+\d+ octeți\.$', value):
        end = i
        rows = []
        while end < len(original_blocks):
            item = original_blocks[end]
            if not isinstance(item, Paragraph):
                break
            match = re.match(r'^(\S+)\s+(\d+ octeți\.)$', item.text)
            if not match:
                break
            rows.append([match[1],match[2]])
            EXPECTED_TEXT.append(plain(item.text))
            end += 1
        grid = before_table(block, 2)
        grid.rows[0].cells[0].text = 'Resursă'
        grid.rows[0].cells[1].text = 'Dimensiune'
        for row in rows:
            for cell, value in zip(grid.add_row().cells,row):
                cell.text = value
        format_table(grid,[14.0,3.2])
        for item in original_blocks[i:end]:
            remove(item)
        append_space_after(grid)
        i = end
        continue
    if value.strip():
        EXPECTED_TEXT.append(plain(value))
        PROOF['source_paragraphs_preserved'] += 1
    if block.style.name == 'Heading 1':
        chapter = int(value.split()[0])
        bookmark(block, chapter)
        block.paragraph_format.page_break_before = True
    elif block.style.name == 'Heading 2':
        border_paragraph(block, left=True)
        block.paragraph_format.left_indent = Cm(.25)
    elif chapter == 6 and block.style.name == 'Inventory' and block.runs and block.runs[0].bold:
        # Source paths act as compact blue section labels for each file.
        block.paragraph_format.space_before = Pt(10)
        block.paragraph_format.space_after = Pt(5)
        block.paragraph_format.keep_with_next = True
        for run in block.runs:
            set_font(run.font, 'Arial', 9 if len(value)>100 else 10, HEADER, run.bold)
        border_paragraph(block, left=True)
        block.paragraph_format.left_indent = Cm(.25)
    else:
        for run in block.runs:
            if value.startswith('Data de referință'):
                set_font(run.font, 'Arial', 9, '60728B')
            elif block.style.name in ('Reference','Inventory'):
                set_font(run.font, 'Times New Roman', 10.5, DARK)
    i += 1

# Repeated table labels are sufficient context on continuation pages. Keep the
# implementation line and table header attached to the section above them.
for block in get_blocks(DOC):
    if isinstance(block, Paragraph) and block.text.startswith('Implementare '):
        block.paragraph_format.keep_with_next = True
    if isinstance(block, Paragraph) and not block.text.strip():
        # Chapter headings carry their own page break; avoid double blank pages.
        if block._p.xpath('.//w:br[@w:type="page"]'):
            remove(block)
        else:
            block.paragraph_format.space_after = Pt(0)
            block.paragraph_format.space_before = Pt(0)
            block.paragraph_format.line_spacing = Pt(5)
            for run in block.runs:
                run.font.size = Pt(5)

DOC.styles['Footer'].paragraph_format.tab_stops.clear_all()
set_font(DOC.styles['Footer'].font,'Arial',9,'60728B')
for sec in DOC.sections:
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin, sec.right_margin = Cm(1.9), Cm(1.9)
    sec.top_margin, sec.bottom_margin = Cm(1.8), Cm(1.7)
    foot = sec.footer.paragraphs[0]
    foot.clear()
    foot.paragraph_format.tab_stops.clear_all()
    foot.paragraph_format.tab_stops.add_tab_stop(Cm(WIDTH), WD_ALIGN_PARAGRAPH.RIGHT)
    foot.paragraph_format.space_after = Pt(0)
    foot.add_run('VibeLink').font.color.rgb = rgb('60728B')
    foot.add_run('\tPagina ').font.color.rgb = rgb('60728B')
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    foot._p.append(fld)
    for run in foot.runs:
        set_font(run.font, 'Arial', 9, '60728B')
    foot.alignment = WD_ALIGN_PARAGRAPH.LEFT

DOC.core_properties.title = 'Documentația aplicației VibeLink'
DOC.core_properties.author = ''
DOC.core_properties.comments = ''
settings = DOC.settings.element
update = settings.find(qn('w:updateFields'))
if update is None:
    update = OxmlElement('w:updateFields')
    settings.append(update)
update.set(qn('w:val'),'true')

DOC.save(TARGET)

# Content preservation is checked independently of visual QA. A style operation
# must retain every requirement and every source entry, including technical names.
loaded = Document(TARGET)
texts = [p.text for p in loaded.paragraphs]
texts += [p.text for t in loaded.tables for row in t.rows for c in row.cells for p in c.paragraphs]
combined = plain('\n'.join(texts))
missing = [value for value in EXPECTED_TEXT if value not in combined and value not in {'Nivel'}]
assert not missing, missing[:10]
ids = [r['id'] for r in PROOF['requirements']]
assert len(ids) == len(set(ids)) == 671
assert all(value in combined for value in ids)
assert combined.count('11 octombrie 2026') == 1
assert not re.search(r'firestore\.rules|backend/server\.js|\bproprietar\b|\bLIC-', combined, re.I)
PROOF.update({'source':str(SOURCE.resolve()), 'output':str(TARGET.resolve()),
              'requirement_count':len(ids), 'difficulty':dict(Counter(r['level'] for r in PROOF['requirements'])),
              'all_source_text_preserved':True, 'expected_content_entries':len(EXPECTED_TEXT),
              'blue_tables':len(loaded.tables), 'style_reference':r'C:\Users\MIHAI\Downloads\Rezolvări Seminar 3 - Complexitate.pdf'})
(OUT/'content-verification.json').write_text(json.dumps(PROOF,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in PROOF.items() if k!='requirements'},ensure_ascii=False,indent=2))

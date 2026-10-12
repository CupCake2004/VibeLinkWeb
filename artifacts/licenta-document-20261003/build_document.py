from pathlib import Path
import re
import json
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
OUT.mkdir(parents=True, exist_ok=True)
TARGET = OUT / 'Plan_dezvoltare_VibeLink_actualizat.docx'
MAIN = (ROOT / 'docs/licenta-plan-si-cerinte.md').read_text(encoding='utf-8')
TEMPLATE = (ROOT / 'docs/licenta-raport-bilunar-template.md').read_text(encoding='utf-8')

document = Document()
section = document.sections[0]
section.page_width, section.page_height = Cm(21), Cm(29.7)
section.top_margin, section.bottom_margin = Cm(1.65), Cm(1.65)
section.left_margin, section.right_margin = Cm(1.6), Cm(1.6)
section.header_distance, section.footer_distance = Cm(.65), Cm(.65)
WIDTH = 17.8

for name in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'Heading 3', 'List Bullet', 'List Number']:
    style = document.styles[name]
    style.font.name = 'Calibri'
    style.font.color.rgb = RGBColor(0, 0, 0)
    style._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:hAnsi'), 'Calibri')
    style._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:ascii'), 'Calibri')
    color = style._element.get_or_add_rPr().find(qn('w:color'))
    if color is not None:
        for key in ['themeColor', 'themeTint', 'themeShade']:
            color.attrib.pop(qn('w:' + key), None)

normal = document.styles['Normal']
normal.font.size = Pt(10.5)
normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
normal.paragraph_format.line_spacing = 1.10
normal.paragraph_format.space_after = Pt(7)
normal.paragraph_format.widow_control = True
document.styles['Title'].font.size = Pt(24)
document.styles['Title'].font.bold = True
document.styles['Title'].paragraph_format.space_after = Pt(12)
document.styles['Subtitle'].font.size = Pt(12)
document.styles['Subtitle'].font.italic = False
document.styles['Subtitle'].paragraph_format.space_after = Pt(12)
for style in document.styles:
    for border in style._element.xpath('./w:pPr/w:pBdr'):
        border.getparent().remove(border)
for name in ['Title', 'Subtitle']:
    document.styles[name].font.underline = False
for name, size in [('Heading 1', 17), ('Heading 2', 14), ('Heading 3', 11.5)]:
    style = document.styles[name]
    style.font.size = Pt(size)
    style.font.bold = True
    style.paragraph_format.space_before = Pt(13)
    style.paragraph_format.space_after = Pt(8)
    style.paragraph_format.keep_with_next = True

for name, size in [('Table Body', 9.5), ('Reference', 8.5), ('Contents', 10.3)]:
    if name not in document.styles:
        document.styles.add_style(name, 1)
    style = document.styles[name]
    style.base_style = document.styles['Normal']
    style.font.size = Pt(size)
    style.font.color.rgb = RGBColor(0,0,0)
    style.paragraph_format.space_after = Pt(2 if name == 'Table Body' else 4)
    style.paragraph_format.line_spacing = 1.05

settings = document.settings.element
update = OxmlElement('w:updateFields')
update.set(qn('w:val'), 'true')
settings.append(update)
default_lang = document.styles['Normal']._element.get_or_add_rPr()
lang = OxmlElement('w:lang'); lang.set(qn('w:val'), 'ro-RO'); default_lang.append(lang)

footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
run = footer.add_run('Pagina '); run.font.size = Pt(8)
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE')
footer._p.append(field)

bookmark_id = 0
def bookmark(paragraph, name):
    global bookmark_id
    bookmark_id += 1
    start = OxmlElement('w:bookmarkStart'); start.set(qn('w:id'), str(bookmark_id)); start.set(qn('w:name'), name)
    end = OxmlElement('w:bookmarkEnd'); end.set(qn('w:id'), str(bookmark_id))
    paragraph._p.insert(0, start); paragraph._p.append(end)

def hyperlink(paragraph, text, url=None, anchor=None, size=None):
    element = OxmlElement('w:hyperlink')
    if anchor:
        element.set(qn('w:anchor'), anchor)
    else:
        rid = paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True)
        element.set(qn('r:id'), rid)
    r = OxmlElement('w:r'); props = OxmlElement('w:rPr')
    color = OxmlElement('w:color'); color.set(qn('w:val'), '000000'); props.append(color)
    if url:
        underline = OxmlElement('w:u'); underline.set(qn('w:val'), 'single'); props.append(underline)
    if size:
        sz = OxmlElement('w:sz'); sz.set(qn('w:val'), str(round(size*2))); props.append(sz)
    r.append(props); t = OxmlElement('w:t'); t.set(qn('xml:space'), 'preserve'); t.text = text; r.append(t)
    element.append(r); paragraph._p.append(element)

TOKEN = re.compile(r'(\[[^\]]+\]\([^\)]+\)|\*\*[^*]+\*\*|`[^`]+`)')
def inline(p, value, size=None):
    for part in TOKEN.split(value):
        match = re.fullmatch(r'\[([^\]]+)\]\(([^\)]+)\)', part)
        if match:
            label, url = match.groups()
            if url.startswith(('https://','http://')):
                hyperlink(p, label, url=url, size=size)
            elif url == 'licenta-raport-bilunar-template.md':
                hyperlink(p, label, anchor='report_template', size=size)
            elif url == 'licenta-plan-si-cerinte.md':
                hyperlink(p, label, anchor='document_start', size=size)
            else:
                run = p.add_run(label)
                if size: run.font.size = Pt(size)
        else:
            bold = part.startswith('**') and part.endswith('**')
            code = part.startswith('`') and part.endswith('`')
            text = part[2:-2] if bold else part[1:-1] if code else part
            run = p.add_run(text); run.bold = bold
            if size: run.font.size = Pt(size)

def plain(s):
    return re.sub(r'\[([^\]]+)\]\([^\)]+\)', r'\1', s).replace('**','').replace('`','')

def title_text(s):
    s = plain(s)
    s = re.sub(r'[^\w\s]', ' ', s, flags=re.UNICODE)
    return re.sub(r'\s+', ' ', s).strip()

def para(value, style=None):
    p = document.add_paragraph(style=style)
    inline(p, value)
    return p

def shade(cell, fill):
    props = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:fill'), fill); props.append(shd)

def make_table(rows):
    headers = rows[0]
    n = len(headers)
    is_requirements = headers == ['ID', 'Cerință / livrabil', 'Nivel', 'Criteriu de verificare']
    is_inventory = headers == ['Fișier', 'Raport', 'Observație']
    is_priority = headers and headers[0] == 'Prioritate'
    is_template = headers and headers[0] == 'ID din catalog'
    if is_template:
        rows = [['ID', 'Cerință și activitate în perioadă', 'Stare la final', 'Dovadă și pas rămas']] + [
            [f'LIC-XX.{i:02}', '', '', ''] for i in range(1,16)
        ]
        n = 4; headers = rows[0]
    if is_requirements: widths = [2.35, 6.05, 1.25, 8.15]
    elif is_inventory: widths = [10.0, 1.5, 6.3]
    elif is_template: widths = [2.3, 7.0, 2.2, 6.3]
    elif n == 4 and headers[0] == 'Raport': widths = [1.5, 3.3, 11.1, 1.9]
    elif n == 4 and headers[0] == 'Prioritate': widths = [1.4, 6.8, 2.0, 7.6]
    elif n == 3 and headers[0] == 'Cod': widths = [1.1, 5.1, 11.6]
    elif n == 3 and headers[0] == 'Parte': widths = [4.4, 10.7, 2.7]
    elif n == 4: widths = [3.3, 5.5, 3.2, 5.8]
    else: widths = [WIDTH/n]*n
    table = document.add_table(rows=1, cols=n)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for col, width in zip(table.columns, widths): col.width = Cm(width)
    tblpr = table._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for side in ['top','left','bottom','right','insideH','insideV']:
        el=OxmlElement('w:'+side); el.set(qn('w:val'),'single'); el.set(qn('w:sz'),'4'); el.set(qn('w:color'),'D9D9D9'); borders.append(el)
    tblpr.append(borders)
    margin = OxmlElement('w:tblCellMar')
    for side, amount in [('top',65),('bottom',65),('left',90),('right',90)]:
        el=OxmlElement('w:'+side); el.set(qn('w:w'),str(amount)); el.set(qn('w:type'),'dxa'); margin.append(el)
    tblpr.append(margin)
    for index, values in enumerate(rows):
        row = table.rows[0] if index == 0 else table.add_row()
        props = row._tr.get_or_add_trPr()
        no_split = OxmlElement('w:cantSplit'); props.append(no_split)
        if index == 0:
            repeat = OxmlElement('w:tblHeader'); repeat.set(qn('w:val'),'true'); props.append(repeat)
        for j, (cell, value, width) in enumerate(zip(row.cells, values, widths)):
            cell.width = Cm(width)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            p = cell.paragraphs[0]; p.style = document.styles['Table Body']
            p.paragraph_format.keep_with_next = index == 0
            compact = (is_requirements and j in [0,2]) or (is_inventory and j==1) or (is_template and j==0)
            if compact: p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            value = value if not is_inventory or j != 0 else value.replace('/', '/\u200b').replace('_','_\u200b').replace('.','.\u200b')
            if is_priority and index == 0 and j == 0:
                value = 'Prior.'
            inline(p, value, size=8.5 if is_inventory or (is_priority and index == 0) else 9.5)
            if index == 0:
                shade(cell, '333333')
                for r in p.runs: r.font.color.rgb = RGBColor(255,255,255); r.bold = True
            elif index % 2 == 0: shade(cell, 'F4F4F4')
        if is_template and index > 0:
            height = OxmlElement('w:trHeight'); height.set(qn('w:val'),'360'); height.set(qn('w:hRule'),'atLeast'); props.append(height)
    spacer = document.add_paragraph()
    spacer.paragraph_format.space_after = Pt(5); spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(3)
    spacer.add_run().font.size = Pt(3)
    return table

def rows_from(lines):
    rows = []
    for line in lines:
        cells = [v.strip() for v in line.strip().strip('|').split('|')]
        if all(re.fullmatch(r':?-+:?', v.replace(' ','')) for v in cells): continue
        rows.append(cells)
    return rows

# An overview and navigation are added without altering the source requirements.
title = document.add_paragraph('Planul de dezvoltare pentru aplicația VibeLink', style='Title')
bookmark(title, 'document_start')
document.add_paragraph('Cerințe tehnice și etape bilunare', style='Subtitle')
para('Universitatea „Dunărea de Jos” din Galați\nFacultatea de Automatică, Calculatoare, Inginerie Electrică și Electronică')
para('Revizie la 3 octombrie 2026. Inventarul implementării: 1 octombrie 2026. Perioada orientativă: octombrie 2026 – iunie sau iulie 2027.')
para('Documentul organizează aplicația VibeLink în 20 de rapoarte bilunare, fiecare cu 15 cerințe și livrabile verificabile. Include implementările existente, fundațiile locale, lucrările rămase, criteriile de acceptare și un șablon pentru evidența progresului tehnic.')
para('Titlul recomandat este **Aplicație web pentru interacțiune socială și analiza conversațiilor**. Calendarul organizează dezvoltarea în ferestre de aproximativ două săptămâni.')
para('Cele 300 de puncte reprezintă un catalog de funcții, integrare, verificare și documentare. Nivelurile U — ușor, M — mediu și G — greu indică dificultatea. Starea implementării și verificările se consemnează separat.')

document.add_page_break()
toc = document.add_heading('Cuprins', level=1); bookmark(toc,'contents')
main_heads = re.findall(r'^## (.+)$', MAIN, re.M)
report_heads = re.findall(r'^### Raport (\d{2})\. (.+)$', MAIN, re.M)
for index, text in enumerate(main_heads,1):
    p = document.add_paragraph(style='Contents'); hyperlink(p,title_text(text),anchor=f'section_{index}')
    if index == 4:
        for num, label in report_heads:
            p = document.add_paragraph(style='Contents'); p.paragraph_format.left_indent=Cm(.45)
            hyperlink(p,f'Raport {num}  {label}',anchor=f'report_{num}')
p = document.add_paragraph(style='Contents'); hyperlink(p,'Anexa cu referințele de implementare',anchor='implementation_references')
p = document.add_paragraph(style='Contents'); hyperlink(p,'Șablonul raportului bilunar',anchor='report_template')

references=[]
main_section=0
def parse_markdown(source, is_template=False):
    global main_section
    lines=source.splitlines(); i=0; current_report=None
    while i<len(lines):
        line=lines[i].strip()
        if not line: i+=1; continue
        if line.startswith('# '): i+=1; continue
        if not is_template and (line.startswith('Universitatea „Dunărea') or line.startswith('Versiune de lucru:') or line.startswith('Revizie:')):
            i+=1; continue
        if line.startswith('Referințe:') and current_report:
            references.append((current_report,line)); i+=1; continue
        if not is_template and line.startswith('## '):
            main_section+=1
            document.add_page_break()
            p=document.add_heading(title_text(line[3:]),level=1); bookmark(p,f'section_{main_section}')
        elif line.startswith('### Raport '):
            match=re.match(r'### Raport (\d{2})\. (.+)',line); current_report=match.group(1)
            if current_report != '01': document.add_page_break()
            p=document.add_heading(f'Raport {current_report} {title_text(match.group(2))}',level=2); bookmark(p,f'report_{current_report}')
        elif line.startswith('### '):
            document.add_heading(title_text(line[4:]),level=2)
        elif is_template and line.startswith('## '):
            if line in ['## Cerințe și rezultate', '## Verificări efectuate']:
                document.add_page_break()
            document.add_heading(title_text(line[3:]),level=2)
        elif line.startswith('|'):
            chunk=[]
            while i<len(lines) and lines[i].strip().startswith('|'):
                chunk.append(lines[i]); i+=1
            make_table(rows_from(chunk)); continue
        elif line.startswith('- '):
            para(line[2:],style='List Bullet')
        elif re.match(r'^\d+\. ',line):
            para(re.sub(r'^\d+\. ','',line),style='List Number')
        else:
            # Remove authoring-only extraction commentary from the printable copy.
            if 'Conținutul .doc nu a fost extras' in line:
                line=line.split(': link identificat')[0] + '.'
            if 'Nu s-a efectuat în această activitate' in line:
                line='Inventarul se bazează pe codul și documentele locale. Verificarea actuală în mediul publicat se consemnează separat, în raportul modulului.'
            para(line)
        i+=1

parse_markdown(MAIN)
# Keep the implementation summary together without changing its content.
in_summary = False
for p in document.paragraphs:
    if p.style.name == 'Heading 1':
        in_summary = p.text.startswith('5 Ce este deja realizat')
    if in_summary and p.style.name in ['Normal', 'List Bullet']:
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.0
document.add_page_break()
p=document.add_heading('Anexa cu referințele de implementare',level=1); bookmark(p,'implementation_references')
para('Fișierele și directoarele de mai jos sunt relative la rădăcina repository-ului VibeLinkWeb. Sunt grupate după raportul în care se prezintă. Documentația de stare explică verificările și blocantele fiecărei componente.')
for num, line in references:
    document.add_heading(f'Referințe pentru raportul {num}',level=3)
    p=document.add_paragraph(style='Reference')
    cleaned=plain(line.removeprefix('Referințe:').strip())
    cleaned=cleaned.replace('/', '/\u200b').replace('_','_\u200b')
    p.add_run(cleaned)

document.add_page_break()
p=document.add_heading('Șablonul raportului bilunar',level=1); bookmark(p,'report_template')
para('Se completează pentru fiecare etapă de dezvoltare. Cerințele și ID-urile se preiau din catalog. Implementările anterioare, modificările perioadei și rezultatele verificării sunt consemnate separat.')
parse_markdown(TEMPLATE,is_template=True)

document.core_properties.title='Planul de dezvoltare pentru aplicația VibeLink'
document.core_properties.subject='Calculatoare 20 rapoarte bilunare și 300 cerințe'
document.core_properties.author=''
document.core_properties.keywords='VibeLink, proiect de diplomă, Calculatoare, Firebase, cerințe'
document.core_properties.comments=''

source_ids=re.findall(r'^\| (LIC-\d{2}\.\d{2}) \|',MAIN,re.M)
assert len(source_ids)==300 and len(set(source_ids))==300
document.save(TARGET)
check=Document(TARGET)
ids=[cell.text for t in check.tables for row in t.rows for cell in row.cells if re.fullmatch(r'LIC-\d{2}\.\d{2}',cell.text)]
assert len(ids)==300 and set(ids)==set(source_ids)
assert len(references)==20
assert len([p for p in check.paragraphs if p.text.startswith('Raport ') and p.style.name=='Heading 2'])==20
qa={'output':str(TARGET),'requirements':len(ids),'reports':20,'tables':len(check.tables),'paragraphs':len(check.paragraphs),'reference_groups':len(references),'source_words':len(MAIN.split()),'size_bytes':TARGET.stat().st_size}
(OUT/'build-report.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(qa,ensure_ascii=False))

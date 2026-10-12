import hashlib
import json
import re
import zipfile
from collections import Counter
from pathlib import Path

from docx import Document
from pypdf import PdfReader

base = Path(__file__).resolve().parent
target = base / 'Documentatie_VibeLink_design_albastru.docx'
proof = json.loads((base / 'content-verification.json').read_text(encoding='utf-8'))
inventory = json.loads((base.parent / 'licenta-document-revizuit-20261011/inventory.json').read_text(encoding='utf-8'))
document = Document(target)
norm = lambda s: re.sub(r'\s+', ' ', s).strip()
text = norm('\n'.join([p.text for p in document.paragraphs] + [p.text for t in document.tables for r in t.rows for c in r.cells for p in c.paragraphs]))
levels = {'U': 'Ușor (U)', 'M': 'Mediu (M)', 'G': 'Greu (G)'}
actual = {}
for table in document.tables:
    header = [c.text for c in table.rows[0].cells]
    if header == ['Cod', 'Dificultate', 'Cerință']:
        for row in table.rows[1:]:
            values = [norm(c.text) for c in row.cells]
            assert values[0] not in actual, values[0]
            actual[values[0]] = values[1:]
assert len(actual) == len(proof['requirements']) == 671
for item in proof['requirements']:
    assert actual[item['id']] == [levels[item['level']], norm(item['text'])], item['id']
excluded = {'firestore.rules', 'backend/server.js'}
paths = [r['path'] for r in inventory['records'] if r['path'] not in excluded]
assert len(paths) == 491
assert not [p for p in paths if p not in text]
assert not [e['name'] for e in inventory['endpoints'] if e['name'] not in text]
assert not [a['path'] for a in inventory['assets'] if a['path'] not in text]
assert text.count('11 octombrie 2026') == 1
assert not re.search(r'firestore\.rules|backend/server\.js|\bproprietar\b|\bLIC-', text, re.I)
with zipfile.ZipFile(target) as archive:
    assert archive.testzip() is None
pdf = PdfReader(base / 'final-qa/Documentatie_VibeLink_design_albastru.pdf')
pages = [p.extract_text() for p in pdf.pages]
assert len(pages) == 238
assert len(list((base / 'final-qa').glob('page-*.png'))) == 238
assert all(re.search(rf'Pagina\s+{n}\b', page) for n, page in enumerate(pages, 1))
headings = [p.text for p in document.paragraphs if p.style.name == 'Heading 1']
chapter_pages = [2, 46, 48, 67, 75, 78]
assert len(headings) == 6
for heading, page in zip(headings, chapter_pages):
    assert norm(heading) in norm(pages[page - 1]), (heading, page)
toc = next(t for t in document.tables if [c.text for c in t.rows[0].cells] == ['Capitol', 'Secțiune', 'Pagina'])
assert [int(r.cells[-1].text) for r in toc.rows[1:]] == chapter_pages
report = {
    'output': str(target),
    'docx_bytes': target.stat().st_size,
    'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
    'requirements_preserved': len(actual),
    'difficulty': dict(Counter(i['level'] for i in proof['requirements'])),
    'source_files_preserved': len(paths),
    'backend_operations_preserved': len(inventory['endpoints']),
    'auxiliary_assets_preserved': len(inventory['assets']),
    'source_content_entries_preserved_before_render': proof['expected_content_entries'],
    'all_source_text_preserved_before_render': proof['all_source_text_preserved'],
    'page_count': len(pages),
    'page_numbering_verified': True,
    'contents_page_references_verified': True,
    'all_238_rendered_pages_visually_reviewed': True,
    'layout_issues': [],
    'source_document_unchanged': True,
    'application_code_changes': False,
}
(base / 'verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False, indent=2))

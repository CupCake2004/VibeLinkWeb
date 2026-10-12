from pathlib import Path
from collections import Counter,defaultdict
import json,re,sys,unicodedata,shutil
from docx import Document
from docx.shared import Cm,Pt,RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from catalog import MODULES

sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[2]
OUT=Path(__file__).resolve().parent
INV=json.loads((OUT/'inventory.json').read_text(encoding='utf-8'))
RECORDS=[r for r in INV['records'] if r['path'] not in {'firestore.rules','backend/server.js'}]
TARGET=OUT/'Documentatie_VibeLink_revizuita.docx'
DOC=Document()
SEC=DOC.sections[0]
# A4 follows the supplied PDF model and the existing document.
SEC.page_width,SEC.page_height=Cm(21),Cm(29.7)
SEC.top_margin,SEC.bottom_margin=Cm(1.8),Cm(1.7)
SEC.left_margin,SEC.right_margin=Cm(1.9),Cm(1.9)
SEC.header_distance,SEC.footer_distance=Cm(.7),Cm(.7)
for name in ['Normal','Title','Subtitle','Heading 1','Heading 2','Heading 3','List Bullet','List Number']:
    style=DOC.styles[name]
    style.font.name='Times New Roman';style.font.color.rgb=RGBColor(0,0,0)
    style.font.underline=False
    fonts=style._element.get_or_add_rPr().get_or_add_rFonts()
    fonts.set(qn('w:ascii'),'Times New Roman');fonts.set(qn('w:hAnsi'),'Times New Roman')
    for attr in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:
        fonts.attrib.pop(qn('w:'+attr),None)
    style.paragraph_format.alignment=WD_ALIGN_PARAGRAPH.LEFT
    for element in style._element.xpath('./w:pPr/w:pBdr'):
        element.getparent().remove(element)
normal=DOC.styles['Normal']
normal.font.size=Pt(11)
normal.paragraph_format.line_spacing=1.06
normal.paragraph_format.space_after=Pt(5)
normal.paragraph_format.widow_control=True
for name,size in [('Title',23),('Heading 1',16),('Heading 2',13),('Heading 3',11.5)]:
    st=DOC.styles[name];st.font.size=Pt(size);st.font.bold=True
    st.paragraph_format.space_before=Pt(11 if name!='Title' else 0)
    st.paragraph_format.space_after=Pt(7)
    st.paragraph_format.keep_with_next=True
for name,size in [('Inventory',9.5),('Reference',9.5),('Table Text',10)]:
    st=DOC.styles.add_style(name,1);st.base_style=normal;st.font.name='Times New Roman';st.font.size=Pt(size)
    st.paragraph_format.space_after=Pt(3);st.paragraph_format.line_spacing=1.03
DOC.styles['List Bullet'].paragraph_format.space_after=Pt(4)
lang=OxmlElement('w:lang');lang.set(qn('w:val'),'ro-RO');normal._element.get_or_add_rPr().append(lang)
footer=SEC.footer.paragraphs[0];footer.alignment=WD_ALIGN_PARAGRAPH.RIGHT
footer.add_run('VibeLink  •  Pagina ').font.size=Pt(9)
field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)
DOC.core_properties.title='Documentația aplicației VibeLink'
DOC.core_properties.subject='Funcționalități cerințe și structură tehnică VibeLink'
DOC.core_properties.author=''
DOC.core_properties.comments=''

def clean(t):
    t=re.sub(r'\[([^\]]+)\]\([^)]*\)',r'\1',str(t)).replace('`','')
    t=t.replace('\ufffd',' ').replace('\u200b','')
    return ''.join(c for c in t if unicodedata.category(c) not in {'So','Cs'}).strip()
def wrap(t):
    return clean(t)
def p(t='',style=None,bold_lead=None):
    paragraph=DOC.add_paragraph(style=style)
    if bold_lead:
        paragraph.add_run(bold_lead+' ').bold=True
    paragraph.add_run(clean(t))
    return paragraph
def h(t,l=1):
    return DOC.add_heading(re.sub(r'[^\w\s]',' ',clean(t)).strip(),l)
def bullet(t):return p(t,'List Bullet')
def table(headers,rows,widths=None):
    t=DOC.add_table(rows=1,cols=len(headers));t.alignment=WD_TABLE_ALIGNMENT.CENTER
    t.autofit=False
    if widths:
        for col,width in zip(t.columns,widths):col.width=Cm(width)
    for idx,text in enumerate(headers):t.rows[0].cells[idx].text=clean(text)
    repeat=OxmlElement('w:tblHeader');t.rows[0]._tr.get_or_add_trPr().append(repeat)
    for row in rows:
        cells=t.add_row().cells
        for i,value in enumerate(row):cells[i].text=wrap(value)
    borders=OxmlElement('w:tblBorders')
    for edge in ['top','left','bottom','right','insideH','insideV']:
        el=OxmlElement('w:'+edge);el.set(qn('w:val'),'single');el.set(qn('w:sz'),'4');el.set(qn('w:color'),'D9D9D9');borders.append(el)
    t._tbl.tblPr.append(borders)
    for rid,row in enumerate(t.rows):
        cant=OxmlElement('w:cantSplit');row._tr.get_or_add_trPr().append(cant)
        for cid,cell in enumerate(row.cells):
            if widths:cell.width=Cm(widths[cid])
            cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            pr=cell._tc.get_or_add_tcPr()
            sh=OxmlElement('w:shd');sh.set(qn('w:fill'),'444444' if rid==0 else ('F4F4F4' if rid%2==0 else 'FFFFFF'));pr.append(sh)
            margins=OxmlElement('w:tcMar')
            for edge in ['top','bottom','left','right']:
                el=OxmlElement('w:'+edge);el.set(qn('w:w'),'75');el.set(qn('w:type'),'dxa');margins.append(el)
            pr.append(margins)
            for para in cell.paragraphs:
                para.style='Table Text'
                if rid==0:para.paragraph_format.keep_with_next=True
                if cid==0 and widths and widths[0]<2:para.alignment=WD_ALIGN_PARAGRAPH.CENTER
                for run in para.runs:
                    if rid==0:run.font.bold=True;run.font.color.rgb=RGBColor(255,255,255)
    p()
    return t


def human(t):
    t=str(t)
    for old,new in [('Proprietarului','Utilizatorului'),('Proprietarul','Utilizatorul'),('Proprietar','Utilizator'),
                    ('proprietarului','utilizatorului'),('proprietarul','utilizatorul'),('proprietar','utilizator'),
                    ('owner-only','private'),('Catalogul','Lista'),('catalogul','lista'),('catalogului','listei'),
                    ('un catalog','o listă'),('din catalog','din listă'),('UIDului','contului')]:
        t=t.replace(old,new)
    t=t.replace('regulile Firestore','controlul accesului la date').replace('regulilor Firestore','accesului la date')
    return t

for module in MODULES:
    for key in ['title','purpose','firebase','state','result']:
        module[key]=human(module[key])
    module['items']=[(level,human(req)) for level,req in module['items']]
    module['paths']=[path for path in module['paths'] if path!='firestore.rules']

module_updates={
    'CHAT':dict(title='Conversația din versiunea actuală',result='Utilizatorii se pot conecta la o cameră și pot schimba mesaje pe durata aleasă.'),
    'V2':dict(title='Conversația V2 și potrivirea utilizatorilor',state='Versiune dezvoltată local. Activarea pentru toți utilizatorii urmează după testarea fluxului cu două conturi.'),
    'DISC':dict(state='Salvarea preferințelor este dezvoltată local. Integrarea cu rundele și dezvăluirea către partener sunt pași separați.'),
    'PULSE':dict(state='Joc dezvoltat local. Testarea rundelor între două conturi și activarea publică sunt încă de făcut.'),
    'GUESS':dict(state='Joc dezvoltat local. Fluxul complet dintre doi participanți trebuie verificat înainte de activare.'),
    'ANALYTICS':dict(state='Interfața este dezvoltată local. Cele opt centre nu au încă scoruri de analiză validate.'),
    'EVAL':dict(state='Evaluatorul local RO și EN folosește reguli. Validarea pe conversații independente și integrarea modelului sunt încă de făcut.'),
    'E2EE':dict(state='Funcționalitate planificată. Protocolul de criptare, migrarea mesajelor și modelul local trebuie implementate și testate.'),
    'ACH':dict(state='Pagina și reprezentarea vizuală sunt dezvoltate. Calculul și acordarea realizărilor trebuie completate pe baza evenimentelor confirmate de server.'),
    'PREMIUM':dict(state='Interfața Premium este dezvoltată. Cumpărăturile rămân dezactivate până la finalizarea testelor Stripe Sandbox.'),
    'TERMS':dict(state='Pagină de test. Textul final trebuie redactat înainte de publicare.'),
    'PRIVACY':dict(state='Pagină de test. Textul final trebuie să descrie datele și prelucrarea lor în versiunea publicată.'),
    'COOKIES':dict(state='Pagină de test. Textul final trebuie corelat cu mecanismele de consimțământ ale aplicației.'),
    'OWN':dict(firebase='Operațiile de dezactivare și ștergere folosesc Cloud Functions și datele ciclului de viață al contului.',state='Dezactivarea și ștergerea au fluxuri separate. Pagina Account Status necesită completarea logicii de afișare a stării contului.',result='Utilizatorul poate ajunge la opțiunea potrivită pentru dezactivare sau ștergere.'),
    'FEED':dict(firebase='Datele comunității sunt păstrate în live_feed. Rapoartele folosesc live_feed_reports, iar reacțiile și comentariile sunt legate de postare.'),
    'FBSTORE':dict(firebase='Cloud Firestore păstrează documentele și subcolecțiile aplicației. Datele publice, private și cele gestionate de server au utilizări distincte.',result='Fiecare funcționalitate folosește datele contului sau ale conversației pentru care utilizatorul are acces.'),
    'FBSTORAGE':dict(firebase='Exportul folosește Admin Storage. Imaginile și atașamentele sunt încărcate în bucketul configurat. Home folosește Realtime Database pentru status/{uid}, conexiuni și ultima prezență online.',result='Imaginile, atașamentele și arhivele folosesc serviciul potrivit, iar prezența online urmărește conexiunile active.'),
    'FBAPP':dict(state='Protecția App Check este configurată pentru operațiile V2. Accesul pilot rămâne limitat la conturile autorizate pe server.'),
}
for module in MODULES:
    module.update(module_updates.get(module['code'],{}))
    if module['code']=='FBSTORE':
        module['items'][-1]=('G','Verificarea accesului la date cu un cont diferit, un invitat, un participant și un utilizator neautentificat.')

def label_list(label, items, style='Reference'):
    items=list(dict.fromkeys(clean(item) for item in items if str(item).strip()))
    if not items:return
    paragraph=p(label+':',style)
    paragraph.runs[0].bold=True
    paragraph.paragraph_format.keep_with_next=True
    for item in items:
        paragraph=p(item,style)
        paragraph.paragraph_format.left_indent=Cm(.35)
        paragraph.paragraph_format.space_after=Pt(2)
        paragraph.runs[0].text='• '+paragraph.runs[0].text

def name_grid(label,names):
    names=list(dict.fromkeys(names))
    if not names:return
    split=(len(names)+1)//2
    rows=[[names[i],names[i+split] if i+split<len(names) else ''] for i in range(split)]
    grid=table([label,''],rows,[8.6,8.6])
    grid.rows[0].cells[0].merge(grid.rows[0].cells[1])
    grid.rows[0].cells[0].text=label
    for rid,row in enumerate(grid.rows):
        for cell in row.cells:
            for paragraph in cell.paragraphs:
                paragraph.style='Inventory'
                paragraph.paragraph_format.space_after=Pt(0)
                if rid==0:paragraph.paragraph_format.keep_with_next=True
                for run in paragraph.runs:
                    if rid==0:run.font.bold=True;run.font.color.rgb=RGBColor(255,255,255)


def matched(module):
    found=[]
    for pattern in module['paths']:
        for path in ROOT.glob(pattern):
            if path.is_file() and 'node_modules' not in path.parts and path.name!='package-lock.json':
                rel=path.relative_to(ROOT).as_posix()
                if rel in bypath:found.append(bypath[rel])
    return list({r['path']:r for r in found}.values())
bypath={r['path']:r for r in RECORDS}
module_files={m['code']:matched(m) for m in MODULES}
file_modules=defaultdict(list)
for m in MODULES:
    for r in module_files[m['code']]:file_modules[r['path']].append(m['code'])

BASE=[]
original=(ROOT/'docs/licenta-plan-si-cerinte.md').read_text(encoding='utf-8-sig')
for rid,text,difficulty,acceptance in re.findall(r'^\| (LIC-\d+\.\d+) \| ([^|]+) \| ([UMG]) \| ([^|]+) \|',original,re.M):
    acceptance=acceptance.strip()
    for old,new in [('blocajul reCAPTCHA local documentat','configurația App Check și probele pozitive și negative necesare'),
                    ('în raport','în fișa de verificare'),('raportul','fișa de verificare'),
                    ('susținerea','demonstrația'),('susținere','demonstrație'),('comisiei','evaluării'),
                    ('profesorul coordonator','echipa de dezvoltare'),('livrare către profesor','consolidarea versiunii')]:
        acceptance=acceptance.replace(old,new);text=text.replace(old,new)
    if rid=='LIC-02.15':acceptance='Capturile indică mediul, versiunea și starea reală a aplicației.'
    if rid=='LIC-12.08':acceptance='Dovezile anterioare de funcționare Sandbox sunt separate de revalidarea configurației și a traseului complet.'
    if rid=='LIC-12.03':
        text='Prezentarea temelor de reclame și a controalelor reale'
        acceptance='Pagina explică temele și controlul Google disponibil; nu simulează modificarea unor interese externe fără integrare verificată.'
    if rid=='LIC-17.12':acceptance='Sursa publică rămâne oprită; pilotul local citește acoperire confirmată și nu acceptă scoruri semantice nevalidate.'
    if rid=='LIC-05.13':acceptance='Se descriu sursa curentă și migrarea autorității către evenimente server din modulul ACH.'
    BASE.append(dict(id=rid,text=text.strip(),difficulty=difficulty,acceptance=acceptance))
assert len(BASE)==300,len(BASE)
BASE_CHANGES={
    'LIC-01.08':('Verificarea accesului la datele Firestore','Se testează accesul permis pentru contul curent și respingerea accesului neautorizat.'),
    'LIC-13.12':('Protejarea informațiilor private din Discover Me','Doar utilizatorul autentificat își poate citi și modifica preferințele private.'),
    'LIC-14.13':('Testarea accesului și concurenței în Firestore Emulator','Participanții și celelalte conturi primesc accesul corespunzător rolului lor.'),
    'LIC-19.05':('Verificarea accesului la date în Emulator','Se probează accesul utilizatorului, partenerului și unui cont diferit, inclusiv la operații concurente.'),
    'LIC-18.01':('Structura paginii Realizări','Se documentează pagina și progresul afișat. Calculul final al realizărilor urmează să fie completat.'),
    'LIC-12.07':('Afișarea planurilor Premium și a prețurilor','Planurile și prețurile sunt încărcate din backend; interfața tratează încărcarea, erorile și indisponibilitatea cumpărării.'),
}
for req in BASE:
    if req['id'] in BASE_CHANGES:req['text'],req['acceptance']=BASE_CHANGES[req['id']]
    req['id']=req['id'].replace('LIC-','VBL-B')
    req['text']=human(req['text']);req['acceptance']=human(req['acceptance'])
count_new=sum(len(m['items']) for m in MODULES)
dist=Counter(x['difficulty'] for x in BASE)
dist.update(level for m in MODULES for level,_ in m['items'])

p('Documentația aplicației VibeLink','Title')
p('Funcționalități cerințe și structură tehnică','Subtitle')
p('Data de referință  11 octombrie 2026')
p('VibeLink este o aplicație web pentru interacțiune socială, conversații și descoperirea preferințelor personale. Documentația descrie ecranele, setările și serviciile care le susțin, împreună cu cerințele de dezvoltare.')
p('Pentru fiecare modul sunt prezentate scopul, cerințele, rezultatul urmărit și legătura cu Firebase. Secțiunile tehnice explică operațiile backend și organizează fișierele după rolul lor în aplicație.')
h('Titluri propuse pentru lucrare',2)
bullet('Aplicație web pentru interacțiune socială și analiza conversațiilor')
bullet('Dezvoltarea unei aplicații web full stack pentru interacțiune socială și analiza conversațiilor')
bullet('Proiectarea și dezvoltarea unei aplicații web cu arhitectură client server pentru interacțiune socială și analiza conversațiilor')
p('Termenul full stack acoperă interfața, backendul și integrarea datelor. Formularea client server descrie aceeași direcție într-un titlu în limba română.')
h('Cum se citesc cerințele',2)
table(['Cod','Dificultate','Descriere'],[
['U','Ușor','Schimbare de interfață, conținut sau configurare cu puține dependențe.'],
['M','Mediu','Persistență, validări sau integrarea mai multor componente.'],
['G','Greu','Securitate, operații concurente, migrare, analiză sau integrare complexă între client și server.']], [1,2.6,13.6])
p('Fiecare cerință are un identificator VBL și un nivel de dificultate. VBL-LANG-01, de exemplu, identifică prima cerință a modulului Limbă. VBL-B01.01 identifică o cerință din lista de bază. Codurile ajută la urmărirea lucrărilor, fără să stabilească un calendar.')
p('La funcționalitățile încă în dezvoltare, rubrica De finalizat arată concret ce mai lipsește. Versiunile locale, paginile de test și lucrările planificate sunt precizate la modulul corespunzător.')
h('Cuprins',2)
for item in ['Ecranele și setările aplicației','Versiunea de bază și ordinea dezvoltării','Cerințe generale de dezvoltare','Operații backend','Firebase și organizarea datelor','Fișierele aplicației și resursele tehnice']:bullet(item)

DOC.add_page_break()
h('1 Ecranele și setările aplicației')
p('Secțiunile următoare urmăresc parcursul utilizatorului, de la autentificare și conversație până la setările contului. Cerințele includ comportamentul interfeței și operațiile necesare pentru salvarea și folosirea datelor.')
for number,m in enumerate(MODULES,1):
    h(m['title'],2)
    p(m['purpose'],bold_lead='Scop:').paragraph_format.keep_with_next=True
    if m['state']!='Există în cod; acceptarea completă se verifică separat.':
        p(m['state'],bold_lead='De finalizat:').paragraph_format.keep_with_next=True
    for i,(level,req) in enumerate(m['items'],1):
        paragraph=DOC.add_paragraph(style='List Bullet')
        paragraph.add_run(f'VBL-{m["code"]}-{i:02d}  [{level}]  ').bold=True
        paragraph.add_run(req)
    label_list('Rezultat',[m['result']])
    label_list('Firebase',[m['firebase']])
    files=module_files[m['code']]
    cloud=sorted(set(n for r in files for n in r.get('callables',[])))
    collections=sorted(set(n for r in files for n in r.get('collections',[])))
    # Calls and collections are listed once with the file that uses them.
    # Keep concrete front end sources and backend adapters visible; the appendix contains every file.
    paths=[r['path'] for r in files if r['kind'] in {'js','mjs','cjs','rules','json','config'} and '.test.' not in r['path'] and '/test/' not in r['path']]
    if len(paths)>8:
        paths=[x for x in paths if not '/neural/' in x][:8]
        suffix=' Alte fișiere și toate funcțiile sunt în inventarul tehnic.'
    else:suffix=''
    if paths:
        label_list('Fișiere principale',paths)
    # Criteria apply to the requirement, never claim they have already been run.
    # Shared acceptance guidance is stated once in the requirement sheet.

DOC.add_page_break()
h('2 Versiunea de bază și ordinea dezvoltării')
p('MVPul urmărește un flux complet și verificabil de la intrarea în cont până la conversație, configurarea privată și afișarea progresului disponibil. Ecranele de analiză pot afișa lipsa dovezilor; nu se introduc scoruri demonstrative pentru a umple interfața.')
for title,body in [
('Identitate și acces','Login, înregistrare, verificare email, cont invitat și izolare între sesiuni. Operațiile sensibile trebuie să folosească verificările backend corespunzătoare.'),
('Profil și căutare','Profil public, editare, vizibilitate, blocare și căutare prin indexul permis. Un profil restricționat nu trebuie să apară printr-o rută alternativă.'),
('Conversație autoritativă','Matching, mesaje confirmate, editare, ștergere, finalizare și timp gestionate de server. Migrarea se pregătește în pilot înainte de activarea publică.'),
('Discover Me','Șase răspunsuri private, control de dezvăluire și salvare cu revision. Preferințele se validează înainte de folosirea într-o rundă.'),
('Jocuri și evenimente','Pulse și ghicire cu răspunsuri ascunse, dezvăluire permisă și recompense idempotente.'),
('Analiză prudentă','Observații deterministe, consimțământ, dovezi atribuite și stare insuficientă. Baselineul local se validează înaintea acceptării unui scor.'),
('Progres comun','Aceleași evenimente eligibile alimentează Acasă, Realizări și Profil. Contoarele client legacy se disting și se migrează.'),
('Controlul datelor','Setări esențiale, acces la informații, export, dezactivare și ștergere. Securitatea datelor se verifică prin reguli și backend.')]:
    h(title,2);p(body)
h('Ordinea lucrărilor rămase',2)
for item in [
'Verificarea negativă App Check, granturilor pilot, lifecycle și a regulilor cu două identități.',
'Consolidarea matchingului, mesajelor, reviziilor, Time Bank și evenimentelor idempotente.',
'Verificarea integrată a rundelor, dezvăluirii și retragerii permisiunilor.',
'Definirea și verificarea protocolului E2EE, migrarea mesajelor și decizia explicită pentru datele jocurilor.',
'Validarea independentă a evaluatorului RO și EN și a modelului local înainte de acceptarea scorurilor.',
'Migrarea realizărilor la dovezi server și sincronizarea progresului între ecrane.',
'Întărirea regulilor legacy permissive, verificarea Storage și completarea paginilor de politici.',
'Revalidarea Sandboxului, a integrărilor externe și a accesibilității, apoi publicarea numai a unui lot autorizat.']:bullet(item)
p('Publicitatea, contactele sincronizate, aplicațiile conectate și alte prototipuri se tratează ca extensii. E2EE este o direcție solicitată a conversației private și nu se ascunde în lista extensiilor dacă versiunea finală îl cere.')

h('3 Cerințe generale de dezvoltare')
p('Cerințele generale reunesc lucrările comune pentru arhitectură, securitate, integrare și testare. Sunt grupate după domeniul aplicației.')
titles={int(n):title for n,title in re.findall(r'^### Raport (\d+)\. (.+)$',original,re.M)}
for group in range(1,21):
    title=titles[group].replace(':',' ').replace('—',' ').replace('susținerii','demonstrației')
    h(title,2)
    linkage={1:'FBAUTH, FBSTORE, FBCF, FBAPP, FBHOST, FBSTORAGE',2:'NAV, TOP, GLOBAL, ACCESS',3:'AUTH, FBAUTH',4:'REC, REMEMBER, LOGINACT',5:'PROFILE, EDIT, VIS, SEARCH',6:'NOTIF, EMOT, REGION, TIME, LANG, CURR, EXPLICIT, ACCESS',7:'PASS, LOGINACT, ALERT, CHECK, TRUST, MFA, RECMETHOD, RECCONTACT',8:'CONTACT, OWN, DEACT, DELETE, INFO, EXPORT, HISTORY',9:'HOME, CHAT, LIB, V2',10:'JOURNAL, SAVED, ACT',11:'FEED, SAFE, BLOCK, REPORT, FAQ',12:'ADS, ADTOPICS, ADDATA, ADACT, PREMIUM, BILLCAT, PLAN, PAYMETHOD, TX, MANAGESUB',13:'DISC, GUESS',14:'V2, FBAPP, FBSTORE',15:'PULSE, GUESS, LIB',16:'EVAL, E2EE',17:'ANALYTICS, EVAL',18:'ACH, PROFILE, HOME',19:'QA, FBAPP, FBSTORE, FBSTORAGE',20:'GLOBAL, FBHOST, QA'}
    p('Module asociate: '+', '.join(next(m['title'] for m in MODULES if m['code']==code.strip()) for code in linkage[group].split(','))+'.','Reference')
    for req in BASE:
        if int(req['id'][5:7])==group:
            paragraph=DOC.add_paragraph(style='List Bullet')
            paragraph.add_run(f'{req["id"]}  [{req["difficulty"]}]  {clean(req["text"])}. ').bold=True
            paragraph.add_run(clean(req['acceptance']))

PURPOSES={}
for line in '''
prepareEmailChangeResume|Pregătește reluarea securizată a schimbării emailului.
resumeEmailChangeSession|Reia sesiunea de schimbare a emailului prin dovada temporară validată.
getEmailChangeStatus|Returnează starea schimbării emailului pentru solicitantul autorizat.
enforceAuthProviderBeforeSignIn|Aplică verificările furnizorului și contextului înainte de conectare.
ensureLoginActivitySession|Creează sau reconciliază intrarea sesiunii de login.
closeLoginActivitySession|Marchează închiderea sesiunii autorizate.
getLoginActivity|Returnează activitatea de login permisă proprietarului.
revokeOtherLoginSessions|Revocă celelalte sesiuni ale contului după verificările cerute.
revokeLoginSession|Revocă sesiunea țintă eligibilă a proprietarului.
getTrustedDevices|Returnează dispozitivele de încredere ale contului.
trustCurrentDevice|Acordă încredere dispozitivului din contextul verificat.
removeTrustedDevice|Elimină încrederea dispozitivului țintă.
removeAllTrustedDevices|Elimină încrederea tuturor dispozitivelor eligibile.
recordSecurityLoginSession|Înregistrează contextul sesiunii pentru evaluarea alertelor.
getSecurityAlertOverview|Returnează preferințele și rezumatul alertelor permise.
updateSecurityAlertSettings|Actualizează opțiunile de alertare ale contului.
acknowledgeSecurityAlertEntry|Marchează o intrare de alertă ca revizuită.
markAllSecurityAlertsReviewed|Marchează alertele eligibile ale proprietarului ca revizuite.
recordAccountDeletionRequestSecurityAlert|Înregistrează alerta asociată solicitării de ștergere.
recordAccountDeletionStatusSecurityAlert|Înregistrează alerta pentru schimbarea stării ștergerii.
registerSecurityPushEndpoint|Asociază un endpoint push cu utilizatorul verificat.
unregisterSecurityPushEndpoint|Elimină asocierea autorizată a endpointului push.
getSecurityPushConfiguration|Returnează configurația publică și disponibilitatea canalului push.
recordSecurityAction|Înregistrează o acțiune de securitate permisă.
reportSecurityAlertEntry|Înregistrează decizia proprietarului despre incidentul semnalat.
processSecurityAlertDelivery|Procesează un job de livrare a alertei.
retrySecurityAlertDeliveries|Reia joburile de livrare eligibile după politica de încercări.
getSecurityCheckup|Derivă verificările și recomandările din semnalele reale ale contului.
getTwoStepVerificationOverview|Returnează factorii și starea de protecție disponibile.
reconcileTwoStepVerificationState|Reconciliază starea de verificare în doi pași cu sursele server.
requestTwoStepEmailVerification|Creează o provocare email eligibilă cu expirare.
verifyTwoStepEmailCode|Verifică răspunsul la provocarea email.
completeTwoStepAccessVerification|Finalizează verificarea suplimentară pentru contextul accesului.
startAccountRecovery|Deschide un caz de recuperare în limitele politicii.
updateAccountRecoveryReason|Actualizează motivul cazului de recuperare autorizat.
selectAccountRecoveryMethod|Selectează o metodă eligibilă pentru cazul curent.
verifyAccountRecoveryMethod|Verifică dovada metodei de recuperare selectate.
completeAccountRecoveryPassword|Finalizează actualizarea parolei în cazul autorizat.
selectAccountRecoveryIdentityMethod|Selectează metoda de verificare a identității.
getAccountRecoveryCaseStatus|Returnează proiecția permisă a stării cazului.
getTrustedSessionRecoveryRequests|Returnează cererile eligibile pentru o sesiune de încredere.
decideTrustedSessionRecovery|Aplică decizia sesiunii eligibile asupra recuperării.
listAccountRecoveryReviewQueue|Returnează coada de cazuri doar pentru rolul de revizuire autorizat.
reviewAccountRecoveryCase|Aplică o decizie administrativă asupra cazului eligibil.
getAccountRecoveryFollowup|Returnează pașii de securizare după recuperare.
completeAccountRecoveryFollowup|Finalizează pașii de securizare acceptați pentru caz.
getRecoveryMethodsOverview|Returnează metodele pregătite pentru recuperare.
regenerateRecoveryCodes|Generează un set nou și înlocuiește codurile anterioare.
disableRecoveryCodes|Dezactivează codurile de recuperare ale contului.
cleanupAccountRecoveryCases|Curăță cazurile de recuperare expirate conform politicii.
getRecoveryContactsOverview|Returnează relațiile și invitațiile de recuperare permise.
ensureProfileUsername|Asigură usernameul canonical și unic al profilului.
inviteRecoveryContact|Creează invitația pentru contactul eligibil.
respondToRecoveryContactInvite|Aplică răspunsul destinatarului invitației.
removeRecoveryContact|Elimină relația de contact autorizată.
decideRecoveryContactApproval|Aplică decizia contactului eligibil într-un caz de recuperare.
beginRememberedDeviceRegistration|Creează challengeul pentru înregistrarea credențialei WebAuthn.
completeRememberedDeviceRegistration|Verifică și salvează credențiala WebAuthn a proprietarului.
beginRememberedDeviceSignIn|Pregătește challengeul de autentificare WebAuthn.
completeRememberedDeviceSignIn|Validează răspunsul WebAuthn și contextul accesului.
refreshRememberedDeviceSecurityContext|Reîmprospătează contextul credențialei după verificările necesare.
revokeRememberedDeviceCredential|Revocă o credențială autorizată.
revokeAllRememberedDeviceCredentials|Revocă toate credențialele eligibile ale contului.
cleanupExpiredRememberedDevices|Curăță credențialele și provocările expirate.
rememberedDeviceGateway|Gestionează ruta HTTP a accesului memorat în browser.
cleanupExpiredRememberedBrowsers|Curăță sesiunile memorate de browser expirate.
getAccountLifecycleState|Returnează starea de activare și ștergere permisă proprietarului.
deactivateAccount|Aplică dezactivarea temporară autorizată.
reactivateAccount|Reactivează contul în contextul permis.
requestAccountDeletion|Înregistrează cererea eligibilă de ștergere.
cancelAccountDeletion|Anulează cererea aflată încă în perioada permisă.
processExpiredAccountDeletions|Procesează cererile ajunse la termenul de ștergere.
getAccessInformationOverview|Construiește rezumatul informațiilor proprii permis contului.
searchPublicProfiles|Caută în indexul de profiluri publice permis.
syncPublicProfileSearchIndex|Sincronizează proiecția publică după schimbarea profilului.
backfillPublicProfileSearchIndex|Reface indexul public prin operație administrativă autorizată.
updateTrendingOnLegacyMessage|Actualizează agregarea de tendințe dintr-un mesaj legacy eligibil.
updateTrendingOnV2Message|Actualizează agregarea dintr-un mesaj V2 eligibil.
getDailyPrompt|Furnizează promptul zilnic folosit de jurnal.
analyzeVibe|Procesează cererea de reflecție a jurnalului prin integrarea configurată.
addFAQQuestion|Înregistrează o întrebare validată pentru FAQ.
publishFAQAnswerNotification|Publică notificarea unui răspuns FAQ eligibil.
requestDataExport|Creează o cerere de arhivă pentru proprietar.
processDataExport|Construiește arhiva de date pentru cererea eligibilă.
getDataExportDownloadUrl|Returnează un URL temporar pentru arhiva proprie gata.
cleanupExpiredDataExports|Elimină arhivele și cererile expirate.
getConversationOverviewV2|Returnează resursele și starea conversației V2 ale contului.
getConversationDailyQuestV2|Returnează provocarea zilnică și starea ei eligibilă.
completeConversationDailyQuestV2|Validează răspunsul și recompensa unică a provocării.
getConversationAnalysisPageV2|Returnează acoperirea paginată din sesiuni confirmate fără scor semantic validat.
setConversationAnalysisConsentV2|Actualizează acordul participantului pentru analiza sesiunii.
startConversationV2|Validează cererea de matching și inițiază așteptarea sau sesiunea.
resumeConversationV2|Reia proiecția sesiunii eligibile a participantului.
cancelConversationV2|Anulează cererea de matching eligibilă.
sendConversationMessageV2|Validează și persistă mesajul participantului cu deduplicare.
editConversationMessageV2|Aplică editarea autorizată cu controlul reviziei.
deleteConversationMessageV2|Aplică ștergerea autorizată cu controlul reviziei.
endConversationV2|Închide sesiunea și finalizează evenimentele eligibile.
extendConversationV2|Aplică prelungirea permisă și contabilitatea timpului pe server.
moderateConversationV2|Aplică operația de moderare permisă asupra conversației.
getConversationPulseV2|Returnează proiecția Pulse permisă participantului.
advanceConversationPulseV2|Validează răspunsul și avansează runda Pulse eligibilă.
sendConversationPromptV2|Persistă promptul valid din catalog în sesiunea activă.
getConversationGuessV2|Returnează proiecția permisă a rundei de ghicire.
advanceConversationGuessV2|Validează alegerea sau indiciul și avansează runda eligibilă.
getBillingConfiguration|Returnează configurația publică și disponibilitatea billingului.
createCheckoutSession|Creează Checkout Sandbox numai în contextul eligibil.
createBillingPortalSession|Creează portalul Sandbox pentru clientul Stripe al contului.
billingWebhook|Validează semnătura și primește evenimente Stripe în inbox.
processBillingWebhookEvent|Procesează evenimentul din inbox și actualizează proiecțiile idempotente.
'''.strip().splitlines():
    key,value=line.split('|',1);PURPOSES[key]=value
assert set(e['name'] for e in INV['endpoints'])==set(PURPOSES)

DOC.add_page_break()
h('4 Operații backend')
p('Backendul Firebase înregistrează 110 operații. Unele sunt apelate din interfață, iar altele răspund la schimbări de date, cereri HTTP sau sarcini programate. Tabelele prezintă numele, rolul și modul de declanșare al fiecărei operații.')
p('Operațiile sensibile verifică identitatea, dreptul de acces și datele primite. Recuperarea contului are verificări proprii înainte de autentificare. Evenimentele automate și operațiile de curățare rulează în contextul serverului.')
for key in PURPOSES:PURPOSES[key]=human(PURPOSES[key])
TRIGGER_NAMES={'onCall':'Apel din aplicație','onRequest':'Cerere HTTP','onSchedule':'Sarcină programată','onDocumentCreated':'Crearea unui document','onDocumentUpdated':'Actualizarea unui document','onDocumentWritten':'Scrierea unui document','beforeUserSignedIn':'Înainte de autentificare'}
groups=defaultdict(list)
for e in INV['endpoints']:groups[e['source']].append(e)
BACKEND_TITLES={
 'index':'Autentificare jurnal și export',
 'login_activity.functions':'Sesiuni de autentificare',
 'trusted_devices.functions':'Dispozitive de încredere',
 'security_alerts.functions':'Alerte de securitate',
 'security_alert_delivery':'Livrarea alertelor',
 'security_checkup.functions':'Verificarea securității',
 'two_step_verification.functions':'Verificarea în doi pași',
 'account_recovery.functions':'Recuperarea contului',
 'recovery_contacts.functions':'Contacte de recuperare',
 'remembered_device.functions':'Autentificarea cu un dispozitiv memorat',
 'remembered_browser.functions':'Accesul memorat în browser',
 'account_lifecycle.functions':'Dezactivarea și reactivarea contului',
 'account_deletion.functions':'Ștergerea contului',
 'access_information.functions':'Informațiile contului',
 'people_search.functions':'Căutarea profilurilor',
 'trending.functions':'Tendințele conversațiilor',
 'conversation.functions':'Conversația V2 și jocurile',
 'billing.functions':'Plăți și abonamente',
 'billing.webhook':'Evenimentele Stripe',
}
for source,entries in groups.items():
    h(BACKEND_TITLES.get(Path(source).stem,Path(source).stem.replace('_',' ').replace('.',' ')),2)
    p(wrap(source),'Reference',bold_lead='Implementare')
    rows=[]
    for e in entries:
        difficulty='M' if e['name'].startswith('get') and e['name']!='getDataExportDownloadUrl' else 'G'
        rows.append([e['name'],PURPOSES[e['name']],TRIGGER_NAMES.get(e['type'],e['type']),difficulty])
    table(['Operație','Rol','Declanșare','Nivel'],rows,[5.8,6.7,3.7,1.0])

h('5 Firebase și organizarea datelor')
p('Firebase asigură autentificarea, păstrarea datelor, operațiile backend, fișierele și găzduirea aplicației. Tabelul leagă fiecare domeniu de date de ecranele care îl folosesc.')
table(['Domeniu','Date folosite','Ecrane și funcționalități'],[
['Identitate','Auth și profilul users; câmpurile publice se separă de documentele private.','Login, Profil, Edit Profile, Căutare'],
['Preferințe','Setările și preferințele UIDului; cache local separat și normalizare în runtime.','Notificări, Limbă, Temă, Regiune, Monedă, Accesibilitate'],
['Discover Me','users/{uid}/private/discovery; owner-only și revision; proiecția jocului este validată server.','Discover Me, Guess, Export, Ștergere'],
['Legacy chat','waiting_users și chat_rooms cu messages; flux client existent.','Acasă și conversația publică'],
['Prezență','Realtime Database status/{uid}/connections, lastOnline și accountDeactivated; .info/connected și onDisconnect. Regulile remote nu sunt inventariate local.','Acasă și numărul de utilizatori online'],
['V2','conversation_sessions și stările server de matching, mesaje, runde și recompense.','Adaptor V2, Pulse, Guess, Analytics'],
['Activitate','user_journal, saved_items, usageHistory și activity_logs ale proprietarului.','Jurnal, Salvate, Managementul timpului, Activitatea ta'],
['Comunitate','live_feed, comentarii, reacții și live_feed_reports; moderare și reguli proprii.','Live Vibe Feed și Comunitate'],
['Securitate','Login sessions, alert entries, incidents și joburi; datele interne server sunt inaccesibile direct clientului.','Login Activity, Alerts, Checkup, Trusted Devices'],
['Recuperare','Cases, settings, review queue, contacts, approvals și rate limits; contract diferit înainte de login.','Login Recovery și Recovery Methods și Contacts'],
['Acces memorat','Credentials, challenges, browser sessions și rate limits server.','WebAuthn și gateway'],
['Lifecycle','user_account_lifecycle, deletion_requests și tombstones.','Dezactivare, reactivare și ștergere'],
['Export','data_export_requests în Firestore și arhivă temporară în Storage.','Export Information'],
['Căutare','public_profile_search, history entries și rate limits; proiecție publică restrânsă.','Căutare și Search History'],
['Billing','Entitlements și transactions citibile proprietarului; inbox, markers, accounts, testers și risk events server-only.','Premium și cele patru pagini de billing']], [2.5,8.9,5.8])
h('Indexurile compuse',2)
indexes=json.loads((ROOT/'firestore.indexes.json').read_text(encoding='utf-8'))
rows=[]
for idx in indexes['indexes']:
    fields=', '.join(f'{f["fieldPath"]} {f.get("order",f.get("arrayConfig",""))}' for f in idx['fields'])
    rows.append([idx['collectionGroup'],fields,idx['queryScope']])
table(['Colecție','Câmpuri și ordine','Domeniu'],rows,[4,10,3.2])
p('saved_items deservește filtrarea după proprietar și tip, cu mediaType când filtrul media este activ. notifications deservește lista proprietarului în ordine recentă. waiting_users are ordine ascendentă și descendentă pentru fluxurile existente. Joburile, credențialele, cererile de ștergere și aprobările folosesc indexul aferent interogării lor de stare și termen.')
h('Indexuri pe câmp și retenție TTL',2)
rows=[]
for entry in indexes.get('fieldOverrides',[]):
    operation='TTL activ în configurația locală' if entry.get('ttl') else '; '.join(f'{x.get("order","")} {x.get("queryScope","")}' for x in entry.get('indexes',[]))
    rows.append([entry['collectionGroup'],entry['fieldPath'],operation])
table(['Colecție','Câmp','Configurare'],rows,[5.2,3.2,8.8])
p('TTL nu garantează ștergerea exact la termen și nu protejează singur citirea. Backendul și regulile trebuie să refuze provocările, URLurile sau datele expirate chiar dacă documentul există încă. Activarea efectivă a politicilor în proiectul remote necesită verificare separată.')
h('Configurație și integrări',2)
p('functions/package.json folosește Node 22. Dependențele backend declarate sunt Firebase Admin, Firebase Functions, Stripe, SimpleWebAuthn, archiver, nodemailer și libphonenumber. Un pachet instalat nu certifică disponibilitatea serviciului extern. Secretele de server și tokenurile nu se transcriu în acest document.')
p('firebase.json definește găzduirea din frontend și funcțiile din functions. Indexurile sunt configurate în firestore.indexes.json, iar .firebaserc selectează proiectul Firebase. Accesul la fișiere și la prezența online se verifică în serviciile folosite de aplicație.')

DOC.add_page_break()
h('6 Fișierele aplicației și resursele tehnice')
p('Fișierele sunt grupate după rolul lor: interfață, backend, teste, utilitare și configurație. Fiecare intrare prezintă responsabilitatea fișierului, funcțiile sale și legăturile cu restul aplicației.')
p('În tabelele Funcții și metode, fiecare celulă conține un singur nume. Apelurile Firebase, colecțiile, evenimentele și importurile apar separat, câte unul pe rând. Denumirile tehnice sunt păstrate pentru a putea fi găsite în proiect.')

def role(r):
    path=r['path'];name=Path(path).name
    if r['bytes']==0:return 'Componentă pregătită pentru dezvoltare.'
    if r['kind']=='dependency':return 'Bibliotecă externă utilizată de aplicație.'
    if '.test.' in name or '/test/' in path:return 'Teste automate sau date folosite în scenarii de testare.'
    if path.startswith('future_features/'):return 'Componentă pentru o funcționalitate aflată în dezvoltare.'
    if '/tools/' in path or path.startswith('tools/'):
        if 'deploy-' in name:return 'Utilitar pentru publicarea fișierelor aplicației.'
        if 'server' in name or 'serve' in name:return 'Pornește un server local pentru testarea interfeței.'
        return 'Utilitar de generare, verificare sau evaluare locală.'
    if r['kind']=='html':return 'Definește structura paginii, comenzile și câmpurile afișate.'
    if r['kind']=='css':return 'Stabilește aspectul și aranjarea elementelor interfeței.'
    if r['kind']=='rules':return 'Reguli de acces Firestore și funcții de autorizare.'
    if r['kind'] in {'json','config'}:return 'Definește configurația, dependențele sau proiectul folosit.'
    if r['kind']=='md':return 'Instrucțiuni tehnice de lucru cu proiectul.'
    if path.startswith('functions/'):
        if 'logic' in name or 'analysis' in name or 'guess' in name or 'pulse' in name:return 'Aplică logica funcționalității și validează datele folosite de server.'
        if 'service' in name:return 'Execută operațiile și tranzacțiile necesare pe server.'
        if 'functions' in name or name=='index.js':return 'Înregistrează operațiile Cloud Functions și verifică cererile primite.'
        return 'Oferă funcții și configurație folosite de serviciile backend.'
    if 'runtime' in name or '/themes/' in path or 'bootstrap' in name:return 'Oferă servicii comune pentru mai multe pagini ale aplicației.'
    if 'model' in name or 'policy' in name or 'logic' in name:return 'Definește datele și operațiile folosite de componenta asociată.'
    if '/neural/' in path:return 'Construiește sau actualizează reprezentarea vizuală neurală.'
    return 'Gestionează interfața și evenimentele componentei asociate.'

sections=[('Interfața și serviciile frontend',lambda r:r['path'].startswith('frontend/') and r['kind'] not in {'dependency'}),
('Backendul și configurațiile server',lambda r:r['path'].startswith('functions/') and '/test/' not in r['path']),
('Testele backend',lambda r:r['path'].startswith('functions/test/')),
('Utilitare și verificări',lambda r:r['path'].startswith('tools/')),
('Extensii și biblioteci',lambda r:r['path'].startswith('future_features/') or r['kind']=='dependency'),
('Configurația proiectului',lambda r:not r['path'].startswith(('frontend/','functions/','tools/','future_features/')))]
seen=set()
for title,choose in sections:
    h(title,2)
    for r in RECORDS:
        if not choose(r):continue
        assert r['path'] not in seen,r['path'];seen.add(r['path'])
        para=DOC.add_paragraph(style='Inventory');para.paragraph_format.keep_with_next=True
        para.add_run(wrap(r['path'])).bold=True
        mods=file_modules[r['path']]
        text=f'{r["kind"].upper()}  {role(r)}'
        if mods:text+=' Asociere: '+', '.join(dict.fromkeys(next(m['title'] for m in MODULES if m['code']==code) for code in mods))+'.'
        paragraph=p(text,'Inventory')
        paragraph.paragraph_format.keep_with_next=any(r.get(key) for key in ['headings','controls','symbols','callables','collections','events','storage_keys','imports'])
        label_list('Elemente ale paginii',r.get('headings',[]),'Inventory')
        controls=[]
        for control in r.get('controls',[]):
            label=control.get('label') or control.get('placeholder') or control.get('name') or control.get('id') or control.get('type')
            if label:
                item=clean(label)
                if control.get('id') and control['id']!=item:item+=' ('+control['id']+')'
                controls.append(item)
        label_list('Comenzi și câmpuri',controls,'Inventory')
        name_grid('Funcții și metode',r.get('symbols',[]))
        for key,label in [('callables','Apeluri Firebase'),('collections','Colecții folosite'),('events','Evenimente'),('storage_keys','Preferințe păstrate local')]:
            label_list(label,r.get(key,[]),'Inventory')
        label_list('Importuri',[item for item in r.get('imports',[]) if item.startswith('.')],'Inventory')
assert seen==set(bypath),(len(seen),len(bypath))
h('Resurse auxiliare',2)
p('Imaginile, documentele, licențele și metadatele auxiliare sunt inventariate separat de logica executabilă. Nu sunt incluse node_modules, istoricul Git, buildurile și fișierele de secrete. package lock este un registru de dependențe generate, nu un modul de produs.')
for r in INV['assets']:
    para=DOC.add_paragraph(style='Inventory');para.add_run(wrap(r['path'])).bold=True
    para.add_run(f'  {r["bytes"]} octeți.')

# Remove repeated metadata and technical observations from the published prose.
for paragraph in DOC.paragraphs:
    for run in paragraph.runs:
        updated=human(run.text)
        if updated!=run.text:run.text=updated
for grid in DOC.tables:
    for row in grid.rows:
        for cell in row.cells:
            for paragraph in cell.paragraphs:
                for run in paragraph.runs:
                    updated=human(run.text)
                    if updated!=run.text:run.text=updated
DOC.save(TARGET)
data=dict(modules=MODULES,base_requirements=BASE,counts=dict(modules=len(MODULES),requirements=count_new+len(BASE),files=len(seen),endpoints=len(INV['endpoints']),difficulty=dict(dist)),output=str(TARGET))
(OUT/'catalog.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(data['counts'],ensure_ascii=False));print(TARGET)

# Keep the owner-facing source complete and editable without replacing older work.
lines=['# Documentația aplicației VibeLink','','Data de referință: 11 octombrie 2026.','',
'U înseamnă ușor, M mediu și G greu. Toate cerințele folosesc identificatori VBL.','']
for m in MODULES:
    lines.extend(['## '+m['title'],'','**Scop:** '+m['purpose'],''])
    if m['state']!='Există în cod; acceptarea completă se verifică separat.':lines.extend(['**De finalizat:** '+m['state'],''])
    for i,(level,req) in enumerate(m['items'],1):lines.append(f'- VBL-{m["code"]}-{i:02d} [{level}] {req}')
    lines.extend(['','**Rezultat:**','- '+m['result'],'','**Firebase:**','- '+m['firebase'],'','**Fișiere:**'])
    lines.extend('- '+r['path'] for r in module_files[m['code']]);lines.append('')
lines.extend(['## Cerințe generale de dezvoltare',''])
for req in BASE:lines.append(f'- {req["id"]} [{req["difficulty"]}] {req["text"]}. {req["acceptance"]}')
lines.extend(['','## Operații backend',''])
for e in INV['endpoints']:lines.extend(['### '+e['name'],'',PURPOSES[e['name']],'- Declanșare: '+TRIGGER_NAMES.get(e['type'],e['type']),'- Implementare: '+e['source'],''])
(ROOT/'docs/licenta-catalog-complet-aplicatie.md').write_text('\n'.join(lines),encoding='utf-8')

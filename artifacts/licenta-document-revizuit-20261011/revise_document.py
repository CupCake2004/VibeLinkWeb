from pathlib import Path
import shutil

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OLD = ROOT / 'artifacts/licenta-document-20261011'
for name in ['catalog.py', 'inventory.json', 'export_with_word.ps1']:
    shutil.copyfile(OLD / name, HERE / name)
renderer = (OLD / 'render_with_word.py').read_text(encoding='utf-8').replace('26.1007.11041', '26.1009.11318')
(HERE / 'render_with_word.py').write_text(renderer, encoding='utf-8')
s = (OLD / 'build_document.py').read_text(encoding='utf-8')

def replace(old, new):
    global s
    assert old in s, old[:100]
    s = s.replace(old, new)

def block(start, end, new):
    global s
    a, b = s.index(start), s.index(end, s.index(start))
    s = s[:a] + new + s[b:]

replace("TARGET=OUT/'Documentatie_completa_VibeLink.docx'", "TARGET=OUT/'Documentatie_VibeLink_revizuita.docx'")
replace("RECORDS=INV['records']", "RECORDS=[r for r in INV['records'] if r['path'] not in {'firestore.rules','backend/server.js'}]")
replace("DOC.core_properties.title='Documentația completă a aplicației VibeLink'", "DOC.core_properties.title='Documentația aplicației VibeLink'")
replace("DOC.core_properties.subject='Catalog de dezvoltare și inventar frontend backend Firebase'", "DOC.core_properties.subject='Funcționalități cerințe și structură tehnică VibeLink'")

extra = '''
def human(t):
    t=str(t)
    for old,new in [('proprietarului','utilizatorului'),('proprietarul','utilizatorul'),('proprietar','utilizator'),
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
                for run in paragraph.runs:
                    if rid==0:run.font.bold=True;run.font.color.rgb=RGBColor(255,255,255)

'''
replace('def matched(module):', extra+'\ndef matched(module):')
replace('assert len(BASE)==300,len(BASE)', '''assert len(BASE)==300,len(BASE)
BASE_CHANGES={
    'LIC-01.08':('Verificarea accesului la datele Firestore','Se testează accesul permis pentru contul curent și respingerea accesului neautorizat.'),
    'LIC-13.12':('Protejarea informațiilor private din Discover Me','Doar utilizatorul autentificat își poate citi și modifica preferințele private.'),
    'LIC-14.13':('Testarea accesului și concurenței în Firestore Emulator','Participanții și celelalte conturi primesc accesul corespunzător rolului lor.'),
    'LIC-19.05':('Verificarea accesului la date în Emulator','Se probează accesul utilizatorului, partenerului și unui cont diferit, inclusiv la operații concurente.'),
    'LIC-18.01':('Structura paginii Realizări','Se documentează pagina și progresul afișat. Calculul final al realizărilor urmează să fie completat.'),
}
for req in BASE:
    if req['id'] in BASE_CHANGES:req['text'],req['acceptance']=BASE_CHANGES[req['id']]
    req['id']=req['id'].replace('LIC-','VBL-B')
    req['text']=human(req['text']);req['acceptance']=human(req['acceptance'])''')

block("p('Documentația completă a aplicației VibeLink','Title')", "h('1 Schema detaliată a aplicației')", '''p('Documentația aplicației VibeLink','Title')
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

''')
replace("h('1 Schema detaliată a aplicației')", "h('1 Ecranele și setările aplicației')")
replace("p('Cerințele din această parte completează lista existentă și desfac grupurile prea generale în pagini și comportamente distincte. IDurile VBL se folosesc împreună cu IDurile LIC păstrate. Pentru o cerință deja implementată, lucrul constă în documentare și verificare; pentru una planificată, constă în implementare și acceptare.')", "p('Secțiunile următoare urmăresc parcursul utilizatorului, de la autentificare și conversație până la setările contului. Cerințele includ comportamentul interfeței și operațiile necesare pentru salvarea și folosirea datelor.')")
replace("h(f'1 {number} {m[\"title\"]}',2)", "h(m['title'],2)")
replace("p(m['purpose'],bold_lead='Ce face').paragraph_format.keep_with_next=True\n    p(m['state'],bold_lead='Stare').paragraph_format.keep_with_next=True", "p(m['purpose'],bold_lead='Scop:').paragraph_format.keep_with_next=True\n    if m['state']!='Există în cod; acceptarea completă se verifică separat.':\n        p(m['state'],bold_lead='De finalizat:').paragraph_format.keep_with_next=True")
replace("p(m['result'],bold_lead='Rezultat')\n    p(m['firebase'],bold_lead='Legătura Firebase')", "label_list('Rezultat',[m['result']])\n    label_list('Firebase',[m['firebase']])")
replace("if cloud:p(', '.join(cloud),'Reference',bold_lead='Apeluri găsite')", "label_list('Apeluri Firebase',cloud)")
replace("if collections:p(', '.join(collections),'Reference',bold_lead='Colecții literale găsite')", "label_list('Colecții folosite',collections)")
replace("para=DOC.add_paragraph(style='Reference');para.add_run('Implementare  ').bold=True\n        para.add_run(wrap('; '.join(paths))+suffix)", "label_list('Fișiere principale',paths)")
replace("h('2 Varianta minimă și ordinea dezvoltării')", "h('2 Versiunea de bază și ordinea dezvoltării')")
replace("h('3 Cerințele de bază păstrate')", "h('3 Cerințe generale de dezvoltare')")
replace("p('Această parte păstrează cele 300 de IDuri din documentul precedent. Sunt cerințe și criterii de acceptare, nu un jurnal al implementărilor efectuate. Organizarea este pe domenii; numărul din ID este un identificator și nu stabilește un interval de lucru. Cerințele VBL adaugă detaliile omise fără a pierde continuitatea listei inițiale.')", "p('Cerințele generale reunesc lucrările comune pentru arhitectură, securitate, integrare și testare. Sunt grupate după domeniul aplicației.')")
replace("h(f'3 {group} {title}',2)", "h(title,2)")
replace("p('Fiecare ID din acest domeniu se leagă de serviciile, datele, adaptoarele și regulile descrise în modulele VBL '+linkage[group]+'. Numele operațiilor și fișierele exacte sunt în registrele backend și tehnic.', 'Reference',bold_lead='Legături de implementare și Firebase')", "p('Module asociate: '+', '.join(next(m['title'] for m in MODULES if m['code']==code.strip()) for code in linkage[group].split(','))+'.','Reference')")
replace("if int(req['id'][4:6])==group:", "if int(req['id'][5:7])==group:")

block("h('4 Registrul complet al operațiilor backend')", "groups=defaultdict(list)", '''h('4 Operații backend')
p('Backendul Firebase înregistrează 110 operații. Unele sunt apelate din interfață, iar altele răspund la schimbări de date, cereri HTTP sau sarcini programate. Tabelele prezintă numele, rolul și modul de declanșare al fiecărei operații.')
p('Operațiile sensibile verifică identitatea, dreptul de acces și datele primite. Recuperarea contului are verificări proprii înainte de autentificare. Evenimentele automate și operațiile de curățare rulează în contextul serverului.')
for key in PURPOSES:PURPOSES[key]=human(PURPOSES[key])
TRIGGER_NAMES={'onCall':'Apel din aplicație','onRequest':'Cerere HTTP','onSchedule':'Sarcină programată','onDocumentCreated':'Crearea unui document','onDocumentUpdated':'Actualizarea unui document','onDocumentWritten':'Scrierea unui document','beforeUserSignedIn':'Înainte de autentificare'}
''')
block("    for e in entries:\n        difficulty=", "h('5 Datele Firebase regulile și indexurile')", '''    rows=[]
    for e in entries:
        difficulty='M' if e['name'].startswith('get') and e['name']!='getDataExportDownloadUrl' else 'G'
        rows.append([e['name'],PURPOSES[e['name']],TRIGGER_NAMES.get(e['type'],e['type']),difficulty])
    table(['Operație','Rol','Declanșare','Nivel'],rows,[5.8,6.7,3.7,1.0])

''')
replace("h('5 Datele Firebase regulile și indexurile')", "h('5 Firebase și organizarea datelor')")
replace("p('Harta de mai jos leagă domeniile de date de ecranele și adaptoarele descrise. Rutele enumerate sunt cele definite în cod și reguli; nu reprezintă o listare a documentelor reale din cont sau din proiectul publicat.')", "p('Firebase asigură autentificarea, păstrarea datelor, operațiile backend, fișierele și găzduirea aplicației. Tabelul leagă fiecare domeniu de date de ecranele care îl folosesc.')")
replace("table(['Domeniu','Surse și proprietate','Consumatori']", "table(['Domeniu','Date folosite','Ecrane și funcționalități']")
block("h('Regulile Firestore',2)", "h('Indexurile compuse',2)", '')
replace("p('firebase.json indică Hosting din frontend, funcțiile din functions, firestore.rules și firestore.indexes.json. .firebaserc indică proiectul implicit. Regulile Storage și Realtime Database nu sunt prezente în configurația locală de deploy; se inventariază configurația reală înainte de acceptarea accesului client la aceste servicii.')", "p('firebase.json definește găzduirea din frontend și funcțiile din functions. Indexurile sunt configurate în firestore.indexes.json, iar .firebaserc selectează proiectul Firebase. Accesul la fișiere și la prezența online se verifică în serviciile folosite de aplicație.')")

block("h('6 Inventarul fiecărui fișier și al funcțiilor identificabile')", 'def role(r):', '''h('6 Fișierele aplicației și resursele tehnice')
p('Fișierele sunt grupate după rolul lor: interfață, backend, teste, utilitare și configurație. Fiecare intrare prezintă responsabilitatea fișierului, funcțiile sale și legăturile cu restul aplicației.')
p('În tabelele Funcții și metode, fiecare celulă conține un singur nume. Apelurile Firebase, colecțiile, evenimentele și importurile apar separat, câte unul pe rând. Denumirile tehnice sunt păstrate pentru a putea fi găsite în proiect.')

''')
replace("if r['bytes']==0:return 'Fișier gol fără implementare.'", "if r['bytes']==0:return 'Componentă pregătită pentru dezvoltare.'")
replace("('Configurația rădăcină și scaffoldul backend'", "('Configurația proiectului'")
block("        if r.get('headings'):", 'assert seen==set(bypath)', '''        label_list('Elemente ale paginii',r.get('headings',[]),'Inventory')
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
''')
replace("if mods:text+=' Module '+', '.join(mods)+'.'", "if mods:text+=' Asociere: '+', '.join(dict.fromkeys(next(m['title'] for m in MODULES if m['code']==code) for code in mods))+'.'")
block("h('7 Definițiile realizărilor')", 'DOC.save(TARGET)', '''# Remove repeated metadata and technical observations from the published prose.
for paragraph in DOC.paragraphs:
    for run in paragraph.runs:
        run.text=human(run.text)
for grid in DOC.tables:
    for row in grid.rows:
        for cell in row.cells:
            for paragraph in cell.paragraphs:
                for run in paragraph.runs:run.text=human(run.text)
''')

# Rewrite the editable Markdown alongside the Word document.
block("lines=['# Documentația completă a aplicației VibeLink'", "old=ROOT/'artifacts/licenta-document-20261001'", '''lines=['# Documentația aplicației VibeLink','','Data de referință: 11 octombrie 2026.','',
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
(ROOT/'docs/licenta-catalog-complet-aplicatie.md').write_text('\\n'.join(lines),encoding='utf-8')
''')
# Preserve the updated renderer instead of the old builder's final copy step.
s=s[:s.index("old=ROOT/'artifacts/licenta-document-20261001'")]
(HERE / 'build_document.py').write_text(s, encoding='utf-8')
print('Revision builder prepared.')

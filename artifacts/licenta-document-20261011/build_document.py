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
RECORDS=INV['records']
TARGET=OUT/'Documentatie_completa_VibeLink.docx'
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
DOC.core_properties.title='Documentația completă a aplicației VibeLink'
DOC.core_properties.subject='Catalog de dezvoltare și inventar frontend backend Firebase'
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
                if cid==0 and widths and widths[0]<2:para.alignment=WD_ALIGN_PARAGRAPH.CENTER
                for run in para.runs:
                    if rid==0:run.font.bold=True;run.font.color.rgb=RGBColor(255,255,255)
    p()
    return t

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
count_new=sum(len(m['items']) for m in MODULES)
dist=Counter(x['difficulty'] for x in BASE)
dist.update(level for m in MODULES for level,_ in m['items'])

p('Documentația completă a aplicației VibeLink','Title')
p('Catalog de funcționalități și cerințe pentru dezvoltare','Subtitle')
p('Data de referință  11 octombrie 2026')
p('Documentul actualizează cerințele existente și completează ecranele, setările, scripturile și integrarea Firebase. Structura urmărește modelul furnizat: fiecare modul explică ce face, rezultatul și cerințele concrete. Lista include implementările existente și lucrările rămase; o cerință existentă nu este prezentată ca fiind realizată din nou.')
p(f'Catalogul are {len(MODULES)} module detaliate, {count_new} cerințe de completare și cele 300 de cerințe de bază păstrate cu IDurile lor. Inventarul acoperă {len(RECORDS)} fișiere de sursă, configurație și verificare, {len(INV["assets"])} resurse auxiliare și {len(INV["endpoints"])} operații backend înregistrate.')
p('Tema urmărește dezvoltarea aplicației web VibeLink pentru interacțiune socială, conversații și analiza lor. Denumirea comercială rămâne VibeLink; titlul academic descrie scopul și poate fi ales din variantele de mai jos.')
h('Titluri propuse',2)
bullet('Varianta recomandată  Aplicație web pentru interacțiune socială și analiza conversațiilor')
bullet('Varianta cu full stack  Dezvoltarea unei aplicații web full stack pentru interacțiune socială și analiza conversațiilor')
bullet('Varianta în română  Proiectarea și dezvoltarea unei aplicații web cu arhitectură client server pentru interacțiune socială și analiza conversațiilor')
p('Full stack descrie lucrul la frontend, backend și integrarea datelor. Expresia dezvoltare completă poate sugera o aplicație finalizată; formularea client server este mai precisă pentru descrierea arhitecturii.')
h('Complexitatea și starea cerințelor',2)
table(['Cod','Complexitate','Interpretare'],[
['U','Ușor','Modificare localizată de interfață, conținut sau configurare cu puține dependențe.'],
['M','Mediu','Persistență, integrare între componente, validări și mai multe stări de verificare.'],
['G','Greu','Securitate, concurență, migrare, analiză, criptare sau integrare complexă între client și server.']], [1,2.6,13.6])
p(f'Distribuția întregului catalog este U {dist["U"]}, M {dist["M"]}, G {dist["G"]}. Litera arată complexitatea estimată, nu severitatea unei erori și nici finalizarea. Starea se notează separat: existent în cod, verificat local, verificat online, parțial, blocat sau planificat.')
p('Documentul folosește citirea codului și documentele de stare locale. Navigarea read only efectuată anterior a confirmat unele pagini în sesiunea de invitat; nu s-au efectuat schimbări de parolă, recuperări, plăți sau ștergeri. Verificarea în cont înregistrat nu a fost continuată, conform instrucțiunii de a lucra direct din proiect. Nu s-au rerulat testele aplicației și nu s-a făcut deploy pentru această documentare.')
h('Starea implementării care condiționează catalogul',2)
bullet('Conversația publică folosește legacy. V2 rămâne o implementare locală cu grant pilot controlat pe server și App Check pentru toate cele 19 callables.')
bullet('Discover Me păstrează șase preferințe într-un document privat editabil. Rundele și dezvăluirile jocurilor sunt stări server distincte.')
bullet('Analytics acceptă opt centre cu valori null. Baselineul semantic RO și EN este local și bazat pe reguli; testele sintetice nu dovedesc validitatea semantică.')
bullet('Mesajele V2 sunt încă stocate în clar. E2EE și modelul pe dispozitiv sunt planificate și nu sunt prezentate ca implementări terminate.')
bullet('Premium și proiecțiile billing există în cod. Plățile comerciale nu sunt activate; verificările Sandbox și configurația reală trebuie păstrate separate.')
bullet('Termenii, confidențialitatea și cookies sunt pagini de test, conform precizării proprietarului. Account Status este un placeholder, iar backend/server.js este gol.')
h('Structura documentului',2)
for item in ['Schema detaliată pe ecrane și setări','Legături către Firebase și fișierele implementării pentru fiecare modul','Varianta minimă și ordinea dezvoltării','Cerințele de bază păstrate cu IDuri stabile','Registrul complet al operațiilor backend','Colecții reguli indexuri și retenție','Inventarul tuturor fișierelor scripturilor funcțiilor și resurselor','Fișa unei cerințe și verificarea acoperirii']:bullet(item)

h('1 Schema detaliată a aplicației')
p('Cerințele din această parte completează lista existentă și desfac grupurile prea generale în pagini și comportamente distincte. IDurile VBL se folosesc împreună cu IDurile LIC păstrate. Pentru o cerință deja implementată, lucrul constă în documentare și verificare; pentru una planificată, constă în implementare și acceptare.')
for number,m in enumerate(MODULES,1):
    h(f'1 {number} {m["title"]}',2)
    p(m['purpose'],bold_lead='Ce face').paragraph_format.keep_with_next=True
    p(m['state'],bold_lead='Stare').paragraph_format.keep_with_next=True
    for i,(level,req) in enumerate(m['items'],1):
        paragraph=DOC.add_paragraph(style='List Bullet')
        paragraph.add_run(f'VBL-{m["code"]}-{i:02d}  [{level}]  ').bold=True
        paragraph.add_run(req)
    p(m['result'],bold_lead='Rezultat')
    p(m['firebase'],bold_lead='Legătura Firebase')
    files=module_files[m['code']]
    cloud=sorted(set(n for r in files for n in r.get('callables',[])))
    collections=sorted(set(n for r in files for n in r.get('collections',[])))
    if cloud:p(', '.join(cloud),'Reference',bold_lead='Apeluri găsite')
    if collections:p(', '.join(collections),'Reference',bold_lead='Colecții literale găsite')
    # Keep concrete front end sources and backend adapters visible; the appendix contains every file.
    paths=[r['path'] for r in files if r['kind'] in {'js','mjs','cjs','rules','json','config'} and '.test.' not in r['path'] and '/test/' not in r['path']]
    if len(paths)>8:
        paths=[x for x in paths if not '/neural/' in x][:8]
        suffix=' Alte fișiere și toate funcțiile sunt în inventarul tehnic.'
    else:suffix=''
    if paths:
        para=DOC.add_paragraph(style='Reference');para.add_run('Implementare  ').bold=True
        para.add_run(wrap('; '.join(paths))+suffix)
    # Criteria apply to the requirement, never claim they have already been run.
    # Shared acceptance guidance is stated once in the requirement sheet.

DOC.add_page_break()
h('2 Varianta minimă și ordinea dezvoltării')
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

h('3 Cerințele de bază păstrate')
p('Această parte păstrează cele 300 de IDuri din documentul precedent. Sunt cerințe și criterii de acceptare, nu un jurnal al implementărilor efectuate. Organizarea este pe domenii; numărul din ID este un identificator și nu stabilește un interval de lucru. Cerințele VBL adaugă detaliile omise fără a pierde continuitatea listei inițiale.')
titles={int(n):title for n,title in re.findall(r'^### Raport (\d+)\. (.+)$',original,re.M)}
for group in range(1,21):
    title=titles[group].replace(':',' ').replace('—',' ').replace('susținerii','demonstrației')
    h(f'3 {group} {title}',2)
    linkage={1:'FBAUTH, FBSTORE, FBCF, FBAPP, FBHOST, FBSTORAGE',2:'NAV, TOP, GLOBAL, ACCESS',3:'AUTH, FBAUTH',4:'REC, REMEMBER, LOGINACT',5:'PROFILE, EDIT, VIS, SEARCH',6:'NOTIF, EMOT, REGION, TIME, LANG, CURR, EXPLICIT, ACCESS',7:'PASS, LOGINACT, ALERT, CHECK, TRUST, MFA, RECMETHOD, RECCONTACT',8:'CONTACT, OWN, DEACT, DELETE, INFO, EXPORT, HISTORY',9:'HOME, CHAT, LIB, V2',10:'JOURNAL, SAVED, ACT',11:'FEED, SAFE, BLOCK, REPORT, FAQ',12:'ADS, ADTOPICS, ADDATA, ADACT, PREMIUM, BILLCAT, PLAN, PAYMETHOD, TX, MANAGESUB',13:'DISC, GUESS',14:'V2, FBAPP, FBSTORE',15:'PULSE, GUESS, LIB',16:'EVAL, E2EE',17:'ANALYTICS, EVAL',18:'ACH, PROFILE, HOME',19:'QA, FBAPP, FBSTORE, FBSTORAGE',20:'GLOBAL, FBHOST, QA'}
    p('Fiecare ID din acest domeniu se leagă de serviciile, datele, adaptoarele și regulile descrise în modulele VBL '+linkage[group]+'. Numele operațiilor și fișierele exacte sunt în registrele backend și tehnic.', 'Reference',bold_lead='Legături de implementare și Firebase')
    for req in BASE:
        if int(req['id'][4:6])==group:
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
h('4 Registrul complet al operațiilor backend')
p('Registrul reproduce exporturile din functions/index.js, inclusiv Object.assign pentru conversație și billing. Sunt 110 operații, nu 110 callables: tipurile de trigger sunt indicate individual. Cerința comună pentru fiecare intrare este documentarea și verificarea scopului, contextului de acces, validării, datelor, retryului și erorilor. Complexitatea se referă la întregul contract, nu doar la numele funcției.')
p('Pentru un callable se verifică contextul Auth și condițiile implementate în adaptor. Recuperarea înainte de login are un contract diferit de o operație a proprietarului. Pentru HTTP se verifică originea, cookieul sau semnătura cerută. Triggerele și operațiile programate au context server; un nume de funcție nu le face invocabile de un client obișnuit.')
groups=defaultdict(list)
for e in INV['endpoints']:groups[e['source']].append(e)
for source,entries in groups.items():
    h(source.replace('functions/','').replace('.js','').replace('.',' ').replace('_',' '),2)
    p(wrap(source),'Reference',bold_lead='Implementare')
    for e in entries:
        difficulty='M' if e['name'].startswith('get') and e['name'] not in {'getDataExportDownloadUrl'} else 'G'
        para=DOC.add_paragraph(style='List Bullet')
        para.add_run(wrap(f'{e["name"]}  [{difficulty}]  ')).bold=True
        para.add_run(' '+PURPOSES[e['name']]+f' Tip {e["type"]}.')
    records=[r for r in RECORDS if r['path']==source]
    cols=sorted(set(c for r in records for c in r.get('collections',[])))
    if cols:p(', '.join(cols),'Reference',bold_lead='Colecții literale în adaptor')
    p('Contractul se urmărește și în fișierele logic, service, providers sau engine importate de acest adaptor. Rutele dinamice și subcolecțiile pot lipsi din extragerea literală; inventarul regulilor completează harta.', 'Reference')

h('5 Datele Firebase regulile și indexurile')
p('Harta de mai jos leagă domeniile de date de ecranele și adaptoarele descrise. Rutele enumerate sunt cele definite în cod și reguli; nu reprezintă o listare a documentelor reale din cont sau din proiectul publicat.')
table(['Domeniu','Surse și proprietate','Consumatori'],[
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
h('Regulile Firestore',2)
p('Regulile locale se găsesc în firestore.rules. Drepturile se verifică pe ruta completă și operația concretă. O subcolecție numită messages nu are automat aceeași regulă sub chat_rooms și conversation_sessions. Sunt necesare probe pozitive și negative; existența regulii în fișier nu dovedește că versiunea respectivă este publicată.')
p('Rute găsite în blocurile match',bold_lead='Inventar')
rules=bypath['firestore.rules']
for offset in range(0,len(rules.get('collections',[])),8):
    para=DOC.add_paragraph(style='Inventory');para.add_run(wrap('; '.join(rules['collections'][offset:offset+8])))
p('Punct de completat: live_feed are încă o regulă legacy largă pentru utilizatori autentificați. Validarea autorului, câmpurilor, comentariilor și moderării trebuie întărită. Pentru stările autoritative V2 și billing, clientul nu trebuie să primească drept de scriere directă.')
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
p('firebase.json indică Hosting din frontend, funcțiile din functions, firestore.rules și firestore.indexes.json. .firebaserc indică proiectul implicit. Regulile Storage și Realtime Database nu sunt prezente în configurația locală de deploy; se inventariază configurația reală înainte de acceptarea accesului client la aceste servicii.')

DOC.add_page_break()
h('6 Inventarul fiecărui fișier și al funcțiilor identificabile')
p('Fiecare fișier inventariat are mai jos o intrare distinctă. Înregistrarea arată tipul, rolul, modulele asociate și numele funcțiilor identificabile static. Pentru HTML sunt incluse titlurile și comenzile sau câmpurile; pentru scripturi sunt incluse apelurile Firebase, colecțiile literale și evenimentele găsite. Funcțiile interne sunt documentate în contextul responsabilității fișierului, nu sunt considerate endpointuri separate.')
p('Extragerea simbolurilor urmărește declarații numite, arrow functions, metode și proprietăți function. Callbackurile anonime nu primesc nume inventate. Numele și legăturile sunt probe de structură, nu o certificare că fiecare ramură a fost executată. Fișierele vendor sunt dependențe externe, iar fișierele goale și prototipurile sunt etichetate distinct.')

def role(r):
    path=r['path'];name=Path(path).name
    if r['bytes']==0:return 'Fișier gol fără implementare.'
    if r['kind']=='dependency':return 'Bibliotecă externă sau cod vendor; nu este logică proprie a aplicației.'
    if '.test.' in name or '/test/' in path:return 'Verificare automată sau fixture; nu este funcție de produs.'
    if path.startswith('future_features/'):return 'Extensie pregătită în zona future_features; nu se presupune activă în navigarea publică.'
    if '/tools/' in path or path.startswith('tools/'):
        if 'deploy-' in name:return 'Utilitar de publicare; nu a fost executat pentru această documentare.'
        if 'server' in name or 'serve' in name:return 'Server local pentru demonstrație sau QA.'
        return 'Utilitar de generare, verificare sau evaluare locală.'
    if r['kind']=='html':return 'Structură de pagină și controale; logica este în controllerul asociat.'
    if r['kind']=='css':return 'Stiluri, layout și stări vizuale ale componentei asociate.'
    if r['kind']=='rules':return 'Reguli de acces Firestore și funcții de autorizare.'
    if r['kind'] in {'json','config'}:return 'Configurație, dependențe sau țintă de proiect; nu dovedește starea remote.'
    if r['kind']=='md':return 'Instrucțiuni de workflow; nu sunt o funcționalitate implementată.'
    if path.startswith('functions/'):
        if 'logic' in name or 'analysis' in name or 'guess' in name or 'pulse' in name:return 'Logică de domeniu și validare; adapterul sau serviciul server o consumă.'
        if 'service' in name:return 'Operații server și tranzacții care compun logica de domeniu.'
        if 'functions' in name or name=='index.js':return 'Adaptor Cloud Functions sau registru de operații; context, date și erori server.'
        return 'Serviciu backend, configurare sau helper consumat de adaptoare.'
    if 'runtime' in name or '/themes/' in path or 'bootstrap' in name:return 'Serviciu comun frontend consumat de pagini și de shell.'
    if 'model' in name or 'policy' in name or 'logic' in name:return 'Model, politică sau funcții pure pentru controllerul asociat.'
    if '/neural/' in path:return 'Componentă a reprezentării neurale; grafică și performanță, fără validare semantică implicită.'
    return 'Controller sau componentă frontend pentru pagina și modulul asociat.'

sections=[('Interfața și serviciile frontend',lambda r:r['path'].startswith('frontend/') and r['kind'] not in {'dependency'}),
('Backendul și configurațiile server',lambda r:r['path'].startswith('functions/') and '/test/' not in r['path']),
('Testele backend',lambda r:r['path'].startswith('functions/test/')),
('Utilitare și verificări',lambda r:r['path'].startswith('tools/')),
('Extensii și biblioteci',lambda r:r['path'].startswith('future_features/') or r['kind']=='dependency'),
('Configurația rădăcină și scaffoldul backend',lambda r:not r['path'].startswith(('frontend/','functions/','tools/','future_features/')))]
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
        if mods:text+=' Module '+', '.join(mods)+'.'
        p(text,'Inventory')
        if r.get('headings'):p('Titluri  '+'; '.join(r['headings']),'Inventory')
        if r.get('controls'):
            controls=[]
            for c in r['controls']:
                label=c.get('label') or c.get('placeholder') or c.get('name') or c.get('id') or c.get('type')
                if label:
                    item=clean(label)
                    if c.get('id') and c['id']!=item:item+=' ['+c['id']+']'
                    controls.append(item)
            if controls:
                para=DOC.add_paragraph(style='Inventory');para.add_run('Controale  ').bold=True
                para.add_run(wrap('; '.join(dict.fromkeys(controls))))
        if r.get('symbols'):
            para=DOC.add_paragraph(style='Inventory');para.add_run('Funcții și metode numite  ').bold=True
            para.add_run(wrap(', '.join(r['symbols'])))
        for key,label in [('callables','Callables'),('collections','Colecții literale'),('events','Evenimente')]:
            if r.get(key):
                para=DOC.add_paragraph(style='Inventory');para.add_run(label+'  ').bold=True
                para.add_run(wrap(', '.join(r[key])))
        # Only literal storage key names, never their values.
        if r.get('storage_keys'):
            para=DOC.add_paragraph(style='Inventory');para.add_run('Chei cache  ').bold=True
            para.add_run(wrap(', '.join(r['storage_keys'])))
        imports=r.get('imports',[])
        internal=[i for i in imports if i.startswith('.')]
        if internal:
            para=DOC.add_paragraph(style='Inventory');para.add_run('Module importate  ').bold=True
            para.add_run(wrap(', '.join(internal)))
assert seen==set(bypath),(len(seen),len(bypath))
h('Resurse auxiliare',2)
p('Imaginile, documentele, licențele și metadatele auxiliare sunt inventariate separat de logica executabilă. Nu sunt incluse node_modules, istoricul Git, buildurile și fișierele de secrete. package lock este un registru de dependențe generate, nu un modul de produs.')
for r in INV['assets']:
    para=DOC.add_paragraph(style='Inventory');para.add_run(wrap(r['path'])).bold=True
    para.add_run(f'  {r["bytes"]} octeți.')

h('7 Definițiile realizărilor')
table(['ID','Titlu','Praguri și criteriu'],[
['msg_sent','Vorbăreț','100, 1000, 10000, 50000, 100000 mesaje'],
['vibe_master','Vibe Master','10, 50, 100, 500 după criteriul legacy Vibe; nu scor semantic validat'],
['expressive','Expresiv','50, 500, 2000, 5000 după contoarele emoji legacy'],
['days_streak','Pe Val','3, 7, 14, 30, 60, 100, 180, 365 zile de streak'],
['journalist','Jurnalistul','5, 15, 50, 100, 365 după daily quests din definiția existentă'],
['time_traveler','Călător în Timp','60, 500, 2000, 10000 după Time Bank'],
['marathon','Maratonistul','20, 40, 60, 120 după criteriul de durată'],
['weekend_warrior','Weekend Warrior','4, 12, 24, 48 după criteriul de weekend'],
['night_owl','Pasăre de Noapte','50, 200, 1000 după activitatea nocturnă definită'],
['early_bird','Matinalul','50, 200, 1000 după activitatea matinală definită'],
['lightning','Fulgerul','20, 100, 500, 2000, 5000 după răspunsuri sub trei secunde']], [3.3,3.7,10.2])
p('Sursa definițiilor este frontend/themes/achievement_definitions.js. Pragul nu certifică automat un eveniment real: motorul legacy și migrarea către evenimente server trebuie documentate separat. Numărul de emoji sau viteza răspunsului nu reprezintă o dovadă de empatie ori calitate semantică.')

h('8 Fișa unei cerințe și acoperirea catalogului')
p('Pentru fiecare ID se folosește o fișă fără calendar. Starea și dovada se actualizează pe măsură ce lucrăm; nu se completează rezultate presupuse.')
for lead,value in [('ID','Identificatorul LIC sau VBL.'),('Complexitate','U, M sau G.'),('Stare','Existent în cod, parțial, verificat local, verificat online, blocat sau planificat.'),('Comportament','Intrarea, validarea, operația și rezultatul cerut.'),('Implementare','Fișierul frontend, adaptorul backend și helperul de domeniu.'),('Firebase','Serviciul, ruta datelor, proprietarul, regula și indexul relevant.'),('Probă','Comanda sau scenariul efectuat, mediul și rezultatul observat.'),('Limită rămasă','Integrare, configurație sau caz încă neverificat.')]:p(value,bold_lead=lead)
p(f'Acoperirea structurală verificată la generare: {len(MODULES)} module, {count_new+len(BASE)} cerințe cu nivel valid, {len(INV["endpoints"])} exporturi backend și {len(seen)} intrări unice în inventarul de fișiere. Toate cele 30 de fișiere HTML din Setări avansate sunt în inventar, inclusiv categoriile și prototipul Account Status.')
p('Documentația este o hartă a implementării și un catalog de dezvoltare. Acceptarea în producție se stabilește prin probele fiecărei cerințe, iar sursele de stare se păstrează în docs pentru conversație, descoperire, analiză, evaluatorul contextual și planul E2EE. O documentare completă nu face automat implementările planificate funcționale.')
DOC.save(TARGET)
data=dict(modules=MODULES,base_requirements=BASE,counts=dict(modules=len(MODULES),requirements=count_new+len(BASE),files=len(seen),endpoints=len(INV['endpoints']),difficulty=dict(dist)),output=str(TARGET))
(OUT/'catalog.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(data['counts'],ensure_ascii=False));print(TARGET)

# Keep the owner-facing source complete and editable without replacing older work.
lines=['# Documentația completă a aplicației VibeLink','','Data de referință: 11 octombrie 2026.','',
'Catalogul actualizează cerințele existente. U înseamnă ușor, M mediu, G greu; complexitatea este separată de starea implementării. Nu există calendar de etape.','']
for m in MODULES:
    lines.extend(['## '+m['title'],'','**Ce face:** '+m['purpose'],'','**Stare:** '+m['state'],''])
    for i,(level,req) in enumerate(m['items'],1):lines.append(f'- VBL-{m["code"]}-{i:02d} [{level}] {req}')
    lines.extend(['','**Rezultat:** '+m['result'],'','**Firebase:** '+m['firebase'],'','**Fișiere:** '+', '.join(r['path'] for r in module_files[m['code']]),''])
lines.extend(['## Cerințele de bază păstrate',''])
for req in BASE:lines.append(f'- {req["id"]} [{req["difficulty"]}] {req["text"]}. {req["acceptance"]}')
lines.extend(['','## Operațiile backend',''])
for e in INV['endpoints']:lines.append(f'- {e["name"]}: {PURPOSES[e["name"]]} Tip {e["type"]}; fișier {e["source"]}.')
lines.extend(['','Inventarul exhaustiv al fișierelor, simbolurilor, controalelor și legăturilor statice este în artifacts/licenta-document-20261011/inventory.json. Documentul Word include acest inventar integral.',''])
(ROOT/'docs/licenta-catalog-complet-aplicatie.md').write_text('\n'.join(lines),encoding='utf-8')
old=ROOT/'artifacts/licenta-document-20261001'
renderer=(old/'render_with_word.py').read_text(encoding='utf-8').replace('26.905.11957','26.1007.11041')
(OUT/'render_with_word.py').write_text(renderer,encoding='utf-8')
shutil.copyfile(old/'export_with_word.ps1',OUT/'export_with_word.ps1')

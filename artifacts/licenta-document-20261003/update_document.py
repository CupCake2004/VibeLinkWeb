from pathlib import Path
from collections import Counter
import re

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
main_path = ROOT / 'docs/licenta-plan-si-cerinte.md'
template_path = ROOT / 'docs/licenta-raport-bilunar-template.md'
main = main_path.read_text(encoding='utf-8')
template = template_path.read_text(encoding='utf-8')

replacements = {
    'Versiune de lucru: 1 octombrie 2026.': 'Revizie: 3 octombrie 2026. Inventarul implementării păstrează referința din 1 octombrie 2026.',
    ' Titlul temei se confirmă cu profesorul coordonator.': '',
    '## 2. Cum folosim lista la întâlnirile bilunare': '## 2. Cum folosim lista în dezvoltarea bilunară',
    'Rapoartele 19–20 consolidează verificarea și lucrarea.': 'Rapoartele 19–20 consolidează verificarea, documentația tehnică și versiunea finală.',
    'Ordinea este logică pentru profesor, nu o cronologie inventată.': 'Ordinea urmărește dependențele dintre modulele aplicației.',
    '## 3. Calendar orientativ al prezentărilor': '## 3. Calendar orientativ al etapelor de dezvoltare',
    'O întâlnire **la două săptămâni**': 'O etapă **la două săptămâni**',
    'vacanțele, sesiunea și disponibilitatea coordonatorului pot reduce sau muta întâlnirile.': 'vacanțele, sesiunea și timpul disponibil pot modifica ferestrele de lucru.',
    'Reuniunea inițială de stabilire a temei poate avea loc la începutul lui octombrie, separat de aceste rapoarte.': 'Definirea inițială a domeniului aplicației precedă aceste etape.',
    'Întâlnirile propuse pentru 24 decembrie și 7 ianuarie se reprogramează sau se înlocuiesc cu un raport scris, în acord cu profesorul. Calendarul nu este un regulament al facultății.': 'Etapele din 24 decembrie și 7 ianuarie se pot muta în funcție de timpul disponibil. Calendarul este o propunere internă de dezvoltare.',
    'fluxul central stabil și un draft complet al lucrării': 'fluxul central stabil și documentația tehnică completă',
    'Dacă predarea oficială este în iunie, activitățile lor se încheie mai devreme, iar întâlnirea din iulie se elimină. Niciun livrabil obligatoriu nu se amână după termenul oficial; păstrăm, pe cât posibil, cel puțin două săptămâni de rezervă înainte de predare.': 'Dacă versiunea finală este necesară în iunie, activitățile lor se încheie mai devreme, iar etapa din iulie se elimină. Păstrăm, pe cât posibil, cel puțin două săptămâni de rezervă înainte de finalizare.',
    '| Modul prezentat |': '| Modul dezvoltat / verificat |',
    'Pentru componentele E,': 'Pentru componentele existente,',
    'Inventarul tehnic existent și delimitarea contribuției pentru proiectul de diplomă.': 'Inventarul tehnic existent și delimitarea funcțiilor aplicației.',
    'Realizarea diagramei arhitecturii și a diagramei de date pentru lucrare': 'Realizarea diagramei arhitecturii și a diagramei de date',
    'Redactarea proiectului de diplomă și pregătirea susținerii': 'Documentație tehnică și consolidarea versiunii finale',
    'Aceasta este o propunere pentru conținutul tehnic, adaptabilă șablonului ACIEE și indicațiilor coordonatorului.': 'Aceasta este o propunere pentru conținutul tehnic, adaptabilă șablonului ACIEE.',
    'Pentru profesor, demonstrația centrală urmărește:': 'Demonstrația funcțională centrală urmărește:',
    'Propunerea de 20 de rapoarte bilunare vine din cerința proprietarului și trebuie armonizată cu coordonatorul;': 'Propunerea de 20 de rapoarte bilunare vine din cerința proprietarului și organizează dezvoltarea aplicației;',
    'Starea fiecărui flux se păstrează în catalog și se confirmă prin raportul său.': 'Starea fiecărui flux se consemnează și se confirmă în raportul său; nivelul din catalog indică dificultatea.',
    '| Stare | Criteriu de verificare |': '| Nivel | Criteriu de verificare |',
}
for old, new in replacements.items():
    assert old in main, old
    main = main.replace(old, new)
main = re.sub(r'^Livrabil pentru coordonator:.*\n?', '', main, flags=re.M)

legend = '''### Nivelul de dificultate al cerințelor

| Cod | Complexitate | Ce presupune |
| --- | --- | --- |
| U | Ușor | Schimbare localizată de interfață, configurare simplă sau documentare, cu puține dependențe. |
| M | Mediu | Integrare între componente, persistență, validări și mai multe scenarii de verificare. |
| G | Greu | Securitate, concurență, migrare de date, analiză contextuală sau integrare complexă frontend–backend. |

Nivelul este o estimare a dificultății de implementare și verificare a cerinței complete, inclusiv pentru funcțiile deja existente. Nu indică severitatea unei erori și nici finalizarea cerinței. Starea reală se completează separat în raport: implementat, verificat local, verificat online, parțial, blocat sau planificat.

Inventarul implementării păstrează referința din 1 octombrie 2026: componente existente în cod, fundații și verificări locale, decizii de arhitectură și activități rămase. Stripe Sandbox are verificări anterioare consemnate și necesită revalidare înainte de demonstrație; acestea nu reprezintă plăți Live.

'''
main = re.sub(r'### Starea inventarului la 1 octombrie 2026\n.*?(?=Inventarul se bazează)', legend, main, flags=re.S)

# Complexity is assessed per requirement, independently from its former implementation status.
levels = {
    1:  'U M M M M M M G M G M M M M M',
    2:  'M U M U U U M M M M M M M M U',
    3:  'U U U M U M M M U M M M M M G',
    4:  'M M G G G M U M G G G G G M G',
    5:  'U M M M U U M M U M M U M G M',
    6:  'U U U U U M M M G M M M M M M',
    7:  'U G G G G G M G G G M M G M G',
    8:  'U G G M M M M G G M G G G G G',
    9:  'M G M G G G M M M M M G M G G',
    10: 'U U U U M G M M M M M M M G G',
    11: 'M M M M U M U M M M U U M G M',
    12: 'U M M M G M M G G G M M G G G',
    13: 'U M G M M M M G M U U G G G G',
    14: 'G G M G G G G G G G M G G G G',
    15: 'M M U G G G G G M G G M G G G',
    16: 'G M G G M G G G G G G G M G G',
    17: 'M M U U M M G M M M U G G M G',
    18: 'U M U U U M M G G G G G G G G',
    19: 'U M M M G G G G G M M M G G G',
    20: 'M U U M M M M M G M U M M M M',
}
levels = {group: values.split() for group, values in levels.items()}
assert all(len(values) == 15 for values in levels.values())

def replace_requirement(match):
    group, number = int(match[1]), int(match[2])
    return f'| LIC-{group:02}.{number:02} | {match[3]} | {levels[group][number - 1]} | {match[5]} |'

main = re.sub(r'^\| LIC-(\d{2})\.(\d{2}) \| (.*?) \| ([ELSAR]) \| (.*?) \|$', replace_requirement, main, flags=re.M)

criteria = {
    '07.01': 'Toate subpaginile de securitate sunt accesibile; navigarea înapoi păstrează contul și starea corectă.',
    '07.02': 'Reautentificare, validarea noii parole și confirmare; erorile și sesiunea expirată sunt tratate explicit.',
    '07.03': 'Starea activă, înscrierea și dezactivarea metodelor sunt coerente între UI și backend, cu verificarea identității.',
    '07.04': 'Înscrierea și challenge-ul TOTP verifică factorul; codurile invalide și reîncercările au comportament documentat.',
    '07.05': 'Challenge SMS, expirare, retrimitere limitată și erori de serviciu; configurarea reală se verifică separat.',
    '07.06': 'Cod cu expirare și încercări limitate, legat de cont și operație; rolul său este separat de Firebase MFA.',
    '07.07': 'Sesiuni, dispozitive și date de acces cu proveniență verificabilă; stări de încărcare, gol și eroare.',
    '07.08': 'Doar proprietarul revocă sesiunea selectată; reluarea accesului este verificată după revocare.',
    '07.09': 'Revocarea celorlalte sesiuni cere confirmare și protejează sesiunea curentă conform politicii.',
    '07.10': 'Adăugare, listare, expirare și retragere a încrederii; verificare după refresh și într-un alt browser.',
    '07.11': 'Categorii și canale de alertă salvate per cont; valori implicite și comportament la salvare eșuată.',
    '07.12': 'Citire, confirmare și raportare a alertelor, doar de proprietar; acțiunile repetate nu dublează efectele.',
    '07.13': 'Retry și deduplicare în backend; erorile sunt observabile, iar livrarea externă necesită o probă reală.',
    '07.14': 'Checklist bazat pe starea reală a parolei, factorilor, recuperării și dispozitivelor, fără rezultate fictive.',
    '07.15': 'Teste cu două conturi: cod expirat, revocare, dispozitiv eliminat și recuperare; accesul terțului este respins.',
    '08.01': 'Date de contact ale proprietarului, mascarea câmpurilor sensibile și stări de încărcare, gol și eroare.',
    '08.02': 'Reautentificare, confirmarea noii adrese și tratarea adreselor invalide sau deja utilizate.',
    '08.03': 'Pregătirea și reluarea sesiunii verifică identitatea, tokenurile și întreruperea fluxului.',
    '08.04': 'Datele afișate au surse identificate; documentele private sunt accesibile doar proprietarului.',
    '08.05': 'Istoric ordonat temporal, limitare a rezultatelor și izolare pe cont; stări fără date și eroare.',
    '08.06': 'Ștergere individuală sau completă conform UI, cu confirmare și rezultat persistent după refresh.',
    '08.07': 'Cerere autentificată, feedback pentru procesare și evitarea solicitărilor duplicate.',
    '08.08': 'Arhiva include datele proprii din modulele inventariate; lipsa datelor și erorile sunt documentate.',
    '08.09': 'Descărcare autorizată pentru proprietar; link expirat, acces terț respins și curățarea fișierelor vechi.',
    '08.10': 'Stările activ, dezactivat și ștergere solicitată corespund backendului și restricțiilor efective.',
    '08.11': 'Confirmare și verificarea identității; efectele asupra accesului și vizibilității sunt coerente.',
    '08.12': 'Reactivarea respectă politica contului și reîncarcă starea; erorile nu lasă UI-ul în stare falsă.',
    '08.13': 'Solicitare, termen și anulare conform politicii; retry nu creează cereri duplicate.',
    '08.14': 'Ștergerea recursivă acoperă date, fișiere și referințe; reluarea după eroare are rezultat verificabil.',
    '08.15': 'Discovery, sesiunile v2 și răspunsurile private sunt incluse conform proprietății și politicii de retenție.',
    '12.01': 'Navigare prin preferințe publicitare; valorile salvate se reîncarcă și sunt izolate pe cont.',
    '12.02': 'Activare, dezactivare și persistență per cont; preferința este separată de consimțământul CMP.',
    '12.03': 'Selectare, eliminare și salvare a temelor; nu se afirmă utilizarea de către Google fără integrare verificată.',
    '12.04': 'Activitatea advertiserilor și datele folosite au surse explicate; listele goale și erorile sunt tratate.',
    '12.05': 'Gate pentru stare necunoscută, acord și retragere; încărcarea reclamelor respectă starea aplicabilă.',
    '12.07': 'Catalog backend pentru planuri și prețuri; stări de încărcare, eroare și cumpărare indisponibilă.',
    '12.09': 'Customer Portal Sandbox accesibil proprietarului; operațiile disponibile și anularea sunt documentate.',
    '12.11': 'Plan, stare, reînnoire și anulare provin din backend; sincronizare după revenirea din portal.',
    '12.12': 'Subpagini pentru metode mascate și tranzacții proprii; ordine, stări fără date și erori, fără date complete de card.',
    '12.15': 'Scenarii Sandbox revalidate și documentate; activarea comercială și AdSense rămân etape separate.',
}

requirements = {
    '01.15': ('Stabilirea domeniului funcțional și a criteriilor de acceptare', 'Se fixează funcțiile obligatorii, dependențele și limita extensiilor opționale.'),
    '20.01': ('Definirea versiunii finale și a domeniului funcțional', 'Lista funcțiilor incluse și a limitelor corespunde versiunii efective.'),
    '20.02': ('Organizarea documentației tehnice a aplicației', 'README, ghidurile și referințele folosesc o structură coerentă și accesibilă.'),
    '20.03': ('Documentarea scopului, utilizatorilor și obiectivelor', 'Problema, utilizatorii și rezultatul urmărit sunt formulate concret.'),
    '20.04': ('Documentarea soluțiilor alese și a fundamentelor', 'Deciziile tehnice și afirmațiile sunt susținute prin surse citate.'),
    '20.08': ('Documentarea implementării fluxului central', 'Se urmărește o conversație de la autentificare până la progres.'),
    '20.09': ('Documentarea metodei de analiză și a limitelor', 'Se explică dovezile, incertitudinea și evaluarea.'),
    '20.10': ('Consolidarea raportului de testare și rezultate', 'Se includ măsurători și rezultate reale, fără performanțe inventate.'),
    '20.11': ('Actualizarea listei de limitări și dezvoltări viitoare', 'Se separă funcțiile realizate de extensiile viitoare.'),
    '20.12': ('Inventarierea dependențelor, licențelor și resurselor', 'Bibliotecile, resursele și instrumentele utilizate au proveniență și licențe consemnate.'),
    '20.13': ('Revizuirea tehnică a documentației și a funcțiilor', 'Instrucțiunile, contractele și scenariile descrise corespund codului și probelor disponibile.'),
    '20.14': ('Pregătirea ghidului și a demonstrației reproductibile', 'Există pași de pornire, traseu principal și capturi de rezervă dintr-o versiune reală.'),
    '20.15': ('Arhivarea versiunii finale și verificarea reproducerii', 'Codul, documentația și probele au versiune identificabilă; configurarea poate fi reprodusă.'),
}

def enrich_requirement(match):
    code, label, level, criterion = match.groups()
    key = code.removeprefix('LIC-')
    if key in requirements:
        label, criterion = requirements[key]
    if key in criteria:
        criterion = criteria[key]
    return f'| {code} | {label} | {level} | {criterion} |'

main = re.sub(r'^\| (LIC-\d{2}\.\d{2}) \| (.*?) \| ([UMG]) \| (.*?) \|$', enrich_requirement, main, flags=re.M)
main = main.replace('Protejarea contului și observabilitatea accesului.', 'Protejarea contului și observabilitatea accesului. Metodele și contactele de recuperare sunt detaliate în raportul 04; datele, exportul și ciclul contului în 08; publicitatea și abonamentele în 12. Sunt acoperite cele șase categorii principale din Setări avansate.')
counts = Counter(re.findall(r'^\| LIC-\d{2}\.\d{2} \| .*? \| ([UMG]) \|', main, re.M))
assert sum(counts.values()) == 300
main = main.replace('Nivelul este o estimare', f'Distribuție: {counts["U"]} cerințe U, {counts["M"]} cerințe M și {counts["G"]} cerințe G.\n\nNivelul este o estimare')

template_replacements = {
    '# Raport bilunar — proiect de diplomă': '# Raport bilunar — dezvoltarea aplicației',
    '- Student: [nume]': '- Responsabil: [nume]',
    '- Coordonator: [nume]\n': '',
    '- Titlul aprobat al proiectului: [titlu]': '- Titlul proiectului: [titlu]',
    '- Data întâlnirii: [data]': '- Data revizuirii: [data]',
    'Un status din inventar E/L/S nu este automat o acceptare completă.': 'Preia nivelul U/M/G din catalog alături de cerință. Dificultatea se păstrează distinctă de starea reală și rezultatul verificării.',
    '## Documentarea lucrării': '## Documentație tehnică actualizată',
    '- Observațiile coordonatorului: [observații]': '- Observații tehnice și probleme identificate: [observații]',
}
for old, new in template_replacements.items():
    assert old in template, old
    template = template.replace(old, new)
assert not re.search(r'profesor|coordonator', main + template, re.I)
main_path.write_text(main, encoding='utf-8')
template_path.write_text(template, encoding='utf-8')

builder = (ROOT / 'artifacts/licenta-document-20261001/build_document.py').read_text(encoding='utf-8')
builder = builder.replace("'Plan_licenta_VibeLink_complet.docx'", "'Plan_dezvoltare_VibeLink_actualizat.docx'")
builder = builder.replace("['ID', 'Cerință / livrabil', 'Stare', 'Criteriu de verificare']", "['ID', 'Cerință / livrabil', 'Nivel', 'Criteriu de verificare']")
builder = builder.replace('Planul proiectului de diplomă pentru aplicația VibeLink', 'Planul de dezvoltare pentru aplicația VibeLink')
builder = builder.replace('Cerințe și rapoarte bilunare pentru specializarea Calculatoare', 'Cerințe tehnice și etape bilunare')
builder = builder.replace('Actualizat la 1 octombrie 2026.', 'Revizie la 3 octombrie 2026. Inventarul implementării: 1 octombrie 2026.')
builder = builder.replace('un șablon de raport pentru profesorul coordonator.', 'un șablon pentru evidența progresului tehnic.')
builder = builder.replace('Calendarul și titlul se confirmă cu profesorul coordonator, în raport cu termenul oficial al promoției.', 'Calendarul organizează dezvoltarea în ferestre de aproximativ două săptămâni.')
builder = builder.replace('Stările existente și locale se păstrează distincte de rezultatele acceptate sau publicate.', 'Nivelurile U — ușor, M — mediu și G — greu indică dificultatea. Starea implementării și verificările se consemnează separat.')
builder = builder.replace("        if line.startswith('Livrabil pentru coordonator:'):\n            i+=1; continue\n", '')
builder = builder.replace('Se completează pentru fiecare întâlnire.', 'Se completează pentru fiecare etapă de dezvoltare.')
assert not re.search(r'profesor|coordonator', builder, re.I)
(OUT / 'build_document.py').write_text(builder, encoding='utf-8')
print('Updated 300 requirements:', dict(counts))

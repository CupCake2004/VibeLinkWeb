# Fundamente existente pentru analiza conversațiilor VibeLink

Verificat: 2026-09-26. Document de cercetare și selecție, fără activarea unor scoruri noi în producție.

## Distincția esențială

Există teorii, scheme de adnotare, instrumente psihometrice și algoritmi publicați. Nu sunt interschimbabili. Un chestionar validat nu devine un detector validat de comportamente prin înlocuirea răspunsurilor cu predicții ale unui LLM. Un standard de adnotare nu garantează corectitudinea clasificatorului. Un rezultat de similaritate nu este o măsură a calității relației.

Cele opt centre sunt o structură de produs, nu un model psihometric deja validat ca ansamblu. Fundamentele de mai jos oferă definiții și metode reutilizabile; adaptarea la chat în română, agregarea per utilizator și reprezentarea vizuală rămân de verificat.

## Metode și limite

| Fundament existent | Tip | Utilizare propusă | Ce nu susține automat |
|---|---|---|---|
| Russell (1980), Circumplex Model of Affect | Model afectiv cu suport empiric | Valență și activare pentru tonul exprimat | Emoția interioară reală dedusă sigur din text |
| Grice (1975), Logic and Conversation | Cadru pragmatic | Definiții pentru claritate, informație suficientă și relevanță | Un scor universal, empiric validat, al persoanei |
| Clark & Brennan (1991), Grounding in Communication | Model al coordonării și înțelegerii comune | Confirmări, clarificări, stabilirea sensului în context | Certitudinea că «da» sau un cuvânt repetat înseamnă înțelegere |
| Sacks, Schegloff & Jefferson (1974), turn-taking | Model al organizării conversației | Ture, succesiune și oportunități de contribuție | Praguri universale de răspuns pentru chat asincron |
| Schegloff, Jefferson & Sacks (1977), repair | Analiză conversațională | Detectarea și rezolvarea problemelor de înțelegere | O măsură completă a gestionării conflictelor sau moralității |
| Bodie (2011), AELS | Scală validată prin autoevaluare și evaluarea celuilalt | Definirea ascultării prin sensing, processing, responding | Un scor AELS valid obținut doar din mesaje |
| Ireland & Pennebaker (2010), Language Style Matching | Măsurătoare computațională publicată | Similaritatea stilului lingvistic al unei perechi | Empatie, compatibilitate sau adaptare direcțională demonstrate printr-un singur scor |
| Integrative Complexity; Conway și colab. (2014), AutoIC | Cadru de codare și instrument automat evaluat | Diferențierea și integrarea perspectivelor în fragmente suficiente | Inteligența generală ori acuratețea automată în română |
| ISO 24617-2:2020, Dialogue Acts | Standard de adnotare | Funcțiile replicilor și relațiile lor | Un model AI deja antrenat sau un test psihologic |
| Reimers & Gurevych (2019), Sentence-BERT | Algoritm/model de reprezentare semantică | Similaritate semantică, grupare tematică, semnale de continuitate | Acord, ascultare sau răspuns corect la întrebare |

## Ce putem implementa concret

### Funcțiile replicilor

Folosim ISO 24617-2 ca referință pentru etichetare și relații. Construim un subset de produs documentat; etichetele simplificate nu sunt prezentate ca implementare completă a standardului. Segmentarea permite mai multe funcții în aceeași replică. Legăm întrebări de răspunsuri și cereri de clarificare de reformulări; modelele identifică aceste relații, iar noi păstrăm dovezile.

### Sincronizare lingvistică

LSM compară frecvențe ale unor categorii de cuvinte funcționale. Forma de bază per categorie este:

`LSM_c = 1 - abs(p_A,c - p_B,c) / (p_A,c + p_B,c + epsilon)`

Apoi se agregă categoriile. Frecvențele trebuie exprimate în aceeași unitate, iar epsilon documentat. Lucrarea originală compară nouă categorii și semnalează problema categoriilor absente din ambele texte. Pentru ferestre foarte scurte sau categorii fără suport raportăm indisponibilitate; aceasta este o regulă de produs care trebuie evaluată. LSM este o proprietate a perechii/ferestrei, nu o trăsătură unilaterală.

Nu copiem dicționare proprietare LIWC în proiect. Se verifică licența resursei alese; o implementare bazată pe alte categorii sau pe POS-tagging este o adaptare, nu o replicare identică. Româna necesită evaluare proprie.

### Afect exprimat

Russell oferă axele valență–activare. NRC VAD oferă scoruri lexicale bazate pe evaluări umane și adaugă dominanța. Pentru prima integrare putem utiliza numai V și A ca semnale, păstrând diferența dintre cuvinte și sensul întregului mesaj. Negația, citarea și sarcasmul necesită context.

NRC VAD are versiuni traduse automat, inclusiv română; acestea nu echivalează cu norme românești evaluate independent. Pagina oficială permite gratuit cercetare/educație necomercială, interzice redistribuirea și cere contact pentru licență comercială. Nu este inclus în pachetul frontend sau în arhivă.

### Reflecție

Integrative Complexity distinge recunoașterea perspectivelor diferite de conectarea lor într-o explicație integrată. AutoIC este un instrument existent; studiul din 2014 a raportat o corelație medie de aproximativ 0,46 cu evaluarea umană pe nouă seturi de date. Este un reper cu limite, nu o justificare pentru scoruri certe din replici scurte.

Nu trimitem conversații către serviciul AutoIC. Alegerea unei implementări locale sau a unui evaluator propriu, condițiile de utilizare și evaluarea pe date potrivite sunt etape ulterioare.

### Relevanță

Sentence-BERT produce reprezentări comparabile prin similaritate cosinus. Alegem un model multilingv adecvat, separat de algoritmul original. Similaritatea este doar un semnal: două afirmații contradictorii pot fi semantic apropiate. Decizia privind răspunsul contextual folosește și funcția replicii, referințele și fereastra conversațională.

## Corelarea cu harta propusă

1. Claritate: Grice + dovezi de grounding; rubrică de produs, încă nevalidată.
2. Continuitate: grounding + semnale semantice SBERT + acte de dialog.
3. Ascultare: grounding + comportamente observabile inspirate din AELS, fără a le numi scor AELS.
4. Reciprocitate: turn-taking și contribuții contextualizate; fără ideal obligatoriu 50/50.
5. Expresivitate/climat exprimat: stil observabil + axele lui Russell; nu diagnostic emoțional.
6. Ritm și coordonare: statistici de latență separate de LSM. Sincronizarea temporală și cea lingvistică nu se confundă.
7. Clarificare: repair. Extinderea la dezacord constructiv cere o rubrică suplimentară, deoarece dezacordul nu este automat o problemă de înțelegere.
8. Reflecție: diferențiere și integrare, pe fragmente suficiente.

## Recomandare de implementare

- Mai întâi: reprezentare comună a turelor și actelor de dialog, autor corect, legături între replici și lipsa datelor reprezentată explicit.
- Apoi: metode deterministe, statistici de timp și LSM adaptat/documentat, pe date demonstrative.
- În paralel conceptual, nu prin noi servicii activate: selecția modelului semantic și a resurselor pentru afect; verificarea limbii, licenței și condițiilor de procesare.
- Abia după aceea: evaluarea contextuală a clarității, ascultării și reflecției, comparată cu exemple adnotate independent.
- Mapperul grafic citește rezultate și incertitudine; alegerea vitezei, luminii și filamentelor rămâne design vizual. Niciuna dintre lucrări nu validează automat această mapare.

Datele umane nu sunt cerute pentru reinventarea modelelor. Ele verifică dacă implementarea noastră reproduce constructul dorit în conversațiile, limba și interfața VibeLink. Exemplele sintetice verifică funcționarea codului, fără să substituie această verificare.

## Surse primare

- Russell, 1980: https://doi.org/10.1037/h0077714 — articol consultat în versiunea încărcată de autor pe ResearchGate: https://www.researchgate.net/publication/235361517_A_Circumplex_Model_of_Affect
- Grice, 1975: https://web.stanford.edu/class/psych205/papers/Grice-1975.pdf
- Clark & Brennan, 1991: https://web.stanford.edu/~clark/1990s/Clark%2C%20H.H.%20_%20Brennan%2C%20S.E.%20_Grounding%20in%20communication_%201991.pdf
- Sacks, Schegloff & Jefferson, 1974: https://pure.mpg.de/pubman/item/item_2376846_3/component/file_2376845/Sacks_1974_simplest_systematics.pdf
- Schegloff, Jefferson & Sacks, 1977: https://doi.org/10.2307/413107
- Bodie, 2011: https://www.tandfonline.com/doi/abs/10.1080/01463373.2011.583495
- Ireland & Pennebaker, 2010: https://emotionbehavior.com/s/ireland_pennebaker_2010.pdf
- Conway și colab., 2014: https://onlinelibrary.wiley.com/doi/10.1111/pops.12021
- AutoIC, implementarea autorilor: https://www.autoic.org/
- ISO 24617-2:2020: https://committee.iso.org/cms/live/live/en/sites/isoorg/contents/data/standard/07/64/76443.html?browse=ics
- Explicația schemei de către autori: https://aclanthology.org/L12-1044/
- Reimers & Gurevych, 2019: https://aclanthology.org/D19-1410/
- Mohammad, 2018, NRC VAD: https://aclanthology.org/P18-1017/
- NRC VAD, resurse și condiții: https://saifmohammad.com/WebPages/nrc-vad.html

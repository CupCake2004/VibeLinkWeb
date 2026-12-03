# Analiza V1 — opt centre, cu o singură contribuție Llama/Qwen

Sunt două domenii separate:

- **Offline:** 16 intrări Llama sintetice pregătite, 6 răspunsuri semantice
  obligatorii per contribuție. Comparația istorică verificată folosește
  rapoartele existente și aceleași referințe; noul candidat nu are rezultate
  pe toate cele 16 contribuții. `offline-eight-centers.json` include baza
  și candidatul anterior pe centru și limbă, regresiile pe celulă, starea
  barei/textului și cele două centre structurale. Reciprocitatea și Ritmul
  sunt recalculate din conversațiile sintetice în aceeași proiecție V1,
  prin calculatoarele existente. Nu se inventează verdict sau abținere dacă
  lipsește răspunsul. Disputa rămâne mascată simetric în comparația decisivă.
- **Perechea plătită, după aprobarea exactă a plafonului:** numai
  `V1-HOLDOUT-RO-02:t3`, P2, prefixul `m0`–`m3`. A este „Am înțeles.”,
  B schimbă explicit tema spre steagul UE. Acest caz expune diferența dintre
  o formulare inteligibilă, deraiere, lipsa Ascultării demonstrabile,
  `A₀` și refuzul de clarificare. O cerere Llama urmată de **cel mult una
  Qwen**, fără retry, fallback sau alte ținte. Llama istoric NU înlocuiește
  răspunsul pe noul prompt. Runnerul nu poate trimite cele 16 intrări ale
  lotului. Oprire la eroare de transport, HTTP, integritate, buget sau
  fereastră de timp. Rezerva rămâne în registru la rezultat necunoscut.

## Aceeași configurație trimisă

Corpurile pereche diferă numai la `model`. Același endpoint, prefix,
instrucțiuni, `response_format` și parametri `temperature=0`, `top_p=1`,
`max_tokens=2304`, `n=1`, `stream=false`. Nu adăugăm `top_k`, `min_p` sau
parametri de gândire. Eficiența tokenizării și politica efectivă a backendului
nu se pot egaliza prin aceste setări. Furnizorul marchează modelul Qwen cu
suport JSON, ceea ce nu garantează conformitatea cu această schemă pe probă.
Dacă există o respingere, o consemnăm; nu schimbăm setările și nu relansăm.

Pentru fiecare dintre cele șase centre, noul prompt cere fragmentul sau
acțiunea concretă, apoi regula centrului. La Clarificare, `counter` cere
ocazia de lămurire și refuz explicit, fără răspuns deja dat. La Exprimare,
`A₀` este distinct de abținerea din lipsă de referent; cere contribuție
evaluabilă, dovadă și delimitarea titularului. Nu se schimbă contractul,
formulele, referințele, articolele istorice sau criteriile.

## După rulare

Verdictele se păstrează exact în recepțiile brute, sigilate înainte de
relectură. Fișa conține câte un rând pe centru, pentru fiecare model:
verdict, ID-uri, textul și autorul surselor, relevanță și suficiență,
interpretare și justificare. Se evaluează inclusiv abținerea necesară și
`A₀`, fără a înlocui ID-uri sau a echivala identificarea cu susținerea.
Dacă episodul e măsurabil, raportăm separat orice regresie față de baza
Llama pe acel caz. Relectura este AI, nu validare independentă.

Perechea nu poate măsura diferența modelului pe EN ori lotul complet.
Pentru bară/text există doar o analiză de sensibilitate simetrică: se
înlocuiesc cele șase celule ale cazului fixat, pe același fundal istoric.
Aceasta nu este un rezultat de la un evaluator hibrid și nu se folosește
pentru activare. Raportul offline are comparația integrală a celor două
rulări istorice, nu pretinde o rulare nouă pentru întregul lot. Nicio
schimbare a modelului de produs, niciun deploy, niciun scor activat.

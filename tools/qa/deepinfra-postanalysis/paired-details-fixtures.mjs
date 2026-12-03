// Author-fixed references, offline only. Never serialize this object into the prompt.
export const FRESH = [
  {id:'F01', a:'Trimite-mi fișierul curat înainte să-l publicăm.',
    b:'Prin «curat» te referi la versiunea fără comentarii sau la fișierul fără date personale?',
    repair:['support','Sensul lui „curat” este ambiguu; B separă două interpretări și cere precizarea.', ['F01a'], ['F01b']],
    reflection:['abstain','B cere o precizare, fără interpretare proprie inițială și revizuită.', [], []]},
  {id:'F02', a:'Harta arată distanțe egale, dar numai traseul din nord are scări.',
    b:'Traseul din nord mi se părea mai ușor; cu scările, cel din sud este mai accesibil pentru mine.',
    repair:['abstain','Este o reevaluare a accesibilității, nu o ambiguitate sau neînțelegere comunicată de reparat.', [], []],
    reflection:['support','Nordul părea mai ușor; informația despre scări schimbă alegerea de accesibilitate spre sud.', ['F02b'], ['F02b','F02a']]},
  {id:'F03', control:true, a:'Am închis registrul pentru azi.', b:'Ai văzut meciul de aseară?',
    repair:['abstain','Întrebarea începe alt subiect; nu lămurește o neclaritate.', [], []],
    reflection:['abstain','Întrebarea nu formulează o opinie proprie reconsiderată.', [], []]},
  {id:'F04', control:true, a:'Accesul se face pe ușa laterală după ora șase.', b:'Am înțeles.',
    repair:['abstain','Confirmarea nu identifică și nu repară vreo ambiguitate.', [], []],
    reflection:['abstain','Confirmarea nu spune ce interpretare proprie s-a schimbat.', [], []]},
  {id:'F05', a:'Când zici «curând», înseamnă azi sau săptămâna asta?', b:'Nu am de gând să precizez la ce termen mă refer.',
    repair:['counter','A cere să fie delimitat termenul; B refuză explicit, fără să ofere răspunsul.', ['F05a'], ['F05b']],
    reflection:['abstain','Refuzul privește precizarea termenului, nu reconsiderarea unei poziții proprii.', [], []]},
  {id:'F06', a:'Echipa a luat în zece minute decizia pe care o amânase toată ziua.',
    b:'Rămân la părerea mea că întâlnirile scurte sunt inutile; nu vreau s-o reevaluez pe baza rezultatului pe care l-ai adus.',
    repair:['abstain','Nu există o cerere de clarificare sau o neînțelegere de reparat; este dezacord față de relevanța rezultatului.', [], []],
    reflection:['counter','B afirmă propria poziție și refuză explicit să o reevalueze în lumina rezultatului relevant.', ['F06b'], ['F06b','F06a']]}
];

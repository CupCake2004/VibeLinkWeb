'use strict';

// Server-owned game content. Rounds store indexes into these lists, so append
// new entries at the end; reordering would change a round that is in progress.
const b = (ro, en) => Object.freeze({ ro, en });
const ab = (prompt, a, c) => Object.freeze({ prompt: b(...prompt), options: Object.freeze([b(...a), b(...c)]) });

const preferences = Object.freeze([
  ab(['Dimineața sau seara?', 'Morning or evening?'], ['Dimineața', 'Morning'], ['Seara', 'Evening']),
  ab(['Munte sau mare?', 'Mountains or seaside?'], ['Munte', 'Mountains'], ['Mare', 'Seaside']),
  ab(['Cafea sau ceai?', 'Coffee or tea?'], ['Cafea', 'Coffee'], ['Ceai', 'Tea']),
  ab(['Film acasă sau ieșit în oraș?', 'Movie at home or a night out?'], ['Film acasă', 'Movie at home'], ['Ieșit în oraș', 'Night out']),
  ab(['Carte sau podcast?', 'Book or podcast?'], ['Carte', 'Book'], ['Podcast', 'Podcast']),
  ab(['Vară sau iarnă?', 'Summer or winter?'], ['Vară', 'Summer'], ['Iarnă', 'Winter']),
  ab(['Pisici sau câini?', 'Cats or dogs?'], ['Pisici', 'Cats'], ['Câini', 'Dogs']),
  ab(['Dulce sau sărat?', 'Sweet or savoury?'], ['Dulce', 'Sweet'], ['Sărat', 'Savoury']),
  ab(['Concert mare sau club mic?', 'Big concert or small venue?'], ['Concert mare', 'Big concert'], ['Club mic', 'Small venue']),
  ab(['Plan detaliat sau improvizație?', 'Detailed plan or improvisation?'], ['Plan detaliat', 'Detailed plan'], ['Improvizație', 'Improvisation']),
  ab(['Mesaj scris sau mesaj vocal?', 'Text or voice message?'], ['Mesaj scris', 'Text'], ['Mesaj vocal', 'Voice message']),
  ab(['Pizza sau sushi?', 'Pizza or sushi?'], ['Pizza', 'Pizza'], ['Sushi', 'Sushi']),
  ab(['Oraș mare sau sat liniștit?', 'Big city or quiet village?'], ['Oraș mare', 'Big city'], ['Sat liniștit', 'Quiet village']),
  ab(['Comedie sau thriller?', 'Comedy or thriller?'], ['Comedie', 'Comedy'], ['Thriller', 'Thriller']),
  ab(['Răsărit sau apus?', 'Sunrise or sunset?'], ['Răsărit', 'Sunrise'], ['Apus', 'Sunset']),
  ab(['Drumeție sau zi la spa?', 'Hike or spa day?'], ['Drumeție', 'Hike'], ['Zi la spa', 'Spa day']),
  ab(['Muzică tare sau liniște?', 'Loud music or silence?'], ['Muzică tare', 'Loud music'], ['Liniște', 'Silence']),
  ab(['Gătit acasă sau livrare?', 'Cook at home or delivery?'], ['Gătit acasă', 'Cook at home'], ['Livrare', 'Delivery']),
  ab(['Călătorie cu avionul sau cu mașina?', 'Travel by plane or by car?'], ['Avion', 'Plane'], ['Mașină', 'Car']),
  ab(['Jocuri video sau jocuri de societate?', 'Video games or board games?'], ['Video', 'Video games'], ['De societate', 'Board games']),
  ab(['Ploaie sau soare?', 'Rain or sunshine?'], ['Ploaie', 'Rain'], ['Soare', 'Sunshine']),
  ab(['Petrecere sau seară liniștită?', 'Party or quiet night?'], ['Petrecere', 'Party'], ['Seară liniștită', 'Quiet night']),
  ab(['Ciocolată neagră sau cu lapte?', 'Dark or milk chocolate?'], ['Neagră', 'Dark'], ['Cu lapte', 'Milk']),
  ab(['Muzeu sau parc de distracții?', 'Museum or theme park?'], ['Muzeu', 'Museum'], ['Parc de distracții', 'Theme park']),
  ab(['Trezit devreme sau dormit mult?', 'Early riser or sleeping in?'], ['Trezit devreme', 'Early riser'], ['Dormit mult', 'Sleeping in']),
  ab(['Serial lung sau film scurt?', 'Long series or short film?'], ['Serial lung', 'Long series'], ['Film scurt', 'Short film']),
  ab(['Cort sau hotel?', 'Tent or hotel?'], ['Cort', 'Tent'], ['Hotel', 'Hotel']),
  ab(['Poze multe sau doar amintiri?', 'Lots of photos or just memories?'], ['Poze multe', 'Lots of photos'], ['Doar amintiri', 'Just memories']),
  ab(['Înghețată sau prăjitură?', 'Ice cream or cake?'], ['Înghețată', 'Ice cream'], ['Prăjitură', 'Cake']),
  ab(['Bicicletă sau plimbare pe jos?', 'Cycling or walking?'], ['Bicicletă', 'Cycling'], ['Pe jos', 'Walking']),
]);

const scenarios = Object.freeze([
  ab(['Plouă în timpul unei excursii împreună. Ce faceți?', 'It rains during a trip together. What do you do?'], ['Intrați într-o cafenea', 'Find a café'], ['Continuați cu umbrelele', 'Keep going with umbrellas']),
  ab(['Aveți o oră liberă într-un oraș nou. Ce alegeți?', 'You have an hour free in a new city. What do you choose?'], ['Explorați fără hartă', 'Explore without a map'], ['Alegeți un loc anume', 'Pick one place to visit']),
  ab(['Se schimbă planul pentru cină. Ce faceți în doi?', 'Dinner plans fall through. What do you do together?'], ['Improvizați ceva acasă', 'Improvise a meal at home'], ['Descoperiți un loc nou', 'Try somewhere new']),
  ab(['Ați câștigat un weekend gratuit. Unde mergeți?', 'You won a free weekend. Where do you go?'], ['Într-o capitală', 'A capital city'], ['Într-o cabană', 'A mountain cabin']),
  ab(['Ratați ultimul tren. Ce faceți?', 'You miss the last train. What now?'], ['Căutați un hotel', 'Find a hotel'], ['Faceți din asta o aventură', 'Turn it into an adventure']),
  ab(['Prietenul tău e trist. Ce faci primul?', 'A friend is sad. What do you do first?'], ['Ascult', 'Listen'], ['Îl scot la o plimbare', 'Take them out for a walk']),
  ab(['Primești o veste foarte bună. Cui îi spui?', 'You get great news. Who do you tell?'], ['Imediat tuturor', 'Everyone right away'], ['Doar celor apropiați', 'Only close people']),
  ab(['Vă certați pe ce film să vedeți. Cum decideți?', 'You disagree on which movie to watch. How do you decide?'], ['Cu banul', 'Flip a coin'], ['Fiecare alege pe rând', 'Take turns choosing']),
  ab(['Ai o zi întreagă fără telefon. Cum e?', 'A whole day without your phone. How is it?'], ['Eliberator', 'Freeing'], ['Stresant', 'Stressful']),
  ab(['Organizați o seară cu prietenii. Ce rol ai?', 'You plan a night with friends. What is your role?'], ['Organizatorul', 'The organiser'], ['Cel care aduce buna dispoziție', 'The good vibes']),
  ab(['Găsești un portofel pe stradă. Ce faci?', 'You find a wallet on the street. What do you do?'], ['Îl duc la poliție', 'Take it to the police'], ['Caut proprietarul singur', 'Find the owner myself']),
  ab(['Vacanța perfectă în doi:', 'The perfect trip for two:'], ['Plan pe ore', 'Hour-by-hour plan'], ['Totul spontan', 'Fully spontaneous']),
  ab(['Ați greșit drumul în excursie. Reacția ta?', 'You took a wrong turn on a trip. Your reaction?'], ['Râd și continuăm', 'Laugh and keep going'], ['Recalculez imediat', 'Recalculate right away']),
  ab(['Un coleg nou nu cunoaște pe nimeni. Ce faci?', 'A new colleague knows nobody. What do you do?'], ['Îl invit la masă', 'Invite them to lunch'], ['Îi las timp să se acomodeze', 'Give them time to settle in']),
  ab(['Aveți 100 de lei pentru o seară. Pe ce îi dați?', 'You have a small budget for one evening. Spend it on:'], ['O experiență', 'An experience'], ['O cină bună', 'A good dinner']),
  ab(['Cineva îți face o surpriză. Cum preferi?', 'Someone surprises you. Which do you prefer?'], ['O petrecere', 'A party'], ['Un gest mic, personal', 'A small personal gesture']),
  ab(['Începe o ploaie de vară. Ce faci?', 'A summer rain starts. What do you do?'], ['Dansez în ploaie', 'Dance in the rain'], ['Mă adăpostesc', 'Take shelter']),
  ab(['Trebuie să alegi un hobby nou în doi:', 'You must pick a new hobby together:'], ['Ceva creativ', 'Something creative'], ['Ceva sportiv', 'Something active']),
  ab(['Vecinii fac zgomot noaptea. Ce faci?', 'Neighbours are noisy at night. What do you do?'], ['Vorbesc cu ei', 'Talk to them'], ['Pun dopuri și dorm', 'Earplugs and sleep']),
  ab(['Ultima zi de vacanță:', 'Last day of holiday:'], ['Profit la maximum', 'Make the most of it'], ['Mă odihnesc înainte de drum', 'Rest before the trip back']),
]);

const truth = Object.freeze([
  b('Ce lucru mărunt te face să râzi aproape de fiecare dată?', 'What small thing makes you laugh almost every time?'),
  b('Ce pasiune ai încerca dacă ai avea o după-amiază liberă?', 'What hobby would you try with an afternoon free?'),
  b('Care e cel mai ciudat obicei al tău?', 'What is your strangest habit?'),
  b('Ce melodie asculți când ai nevoie de energie?', 'What song do you play when you need energy?'),
  b('Care a fost cea mai bună zi din ultima lună?', 'What was the best day of the past month?'),
  b('Ce ai vrut să fii când erai mic?', 'What did you want to be as a child?'),
  b('Ce mâncare n-ai mai mânca niciodată?', 'What food would you never eat again?'),
  b('Ce te enervează cel mai tare la o conversație?', 'What annoys you most in a conversation?'),
  b('Care e cel mai frumos compliment primit vreodată?', 'What is the nicest compliment you ever received?'),
  b('Ce film ai revăzut de cele mai multe ori?', 'Which film have you rewatched the most?'),
  b('Ce lucru ai învățat recent și te-a surprins?', 'What did you learn recently that surprised you?'),
  b('Ce superputere ai alege pentru o zi?', 'Which superpower would you choose for a day?'),
  b('Când ai râs ultima dată cu lacrimi?', 'When did you last laugh until you cried?'),
  b('Ce obiect ai salva primul dintr-un incendiu?', 'What object would you save first from a fire?'),
  b('Ce ți-ar plăcea să faci mai des?', 'What would you like to do more often?'),
  b('Care e cea mai mare aventură a ta de până acum?', 'What is your biggest adventure so far?'),
  b('Ce sfat i-ai da versiunii tale de acum cinci ani?', 'What advice would you give yourself five years ago?'),
  b('Ce te face să te simți acasă?', 'What makes you feel at home?'),
  b('Ce talent ascuns ai?', 'What hidden talent do you have?'),
  b('Care e locul unde ai vrea să te întorci?', 'Which place would you love to go back to?'),
]);

const dare = Object.freeze([
  b('Descrie în trei cuvinte orașul în care ai vrea să te trezești.', 'Describe in three words the city you would like to wake up in.'),
  b('Inventează o reclamă de o propoziție pentru o lingură.', 'Invent a one-sentence ad for a spoon.'),
  b('Scrie un haiku despre ziua ta de azi.', 'Write a haiku about your day today.'),
  b('Descrie-ți dimineața doar cu emoji.', 'Describe your morning using only emoji.'),
  b('Inventează un nume de supererou pentru partener.', 'Invent a superhero name for your partner.'),
  b('Scrie o rimă cu cuvântul „cafea”.', 'Write a rhyme with the word “coffee”.'),
  b('Dă-i partenerului o provocare de o propoziție.', 'Give your partner a one-sentence challenge.'),
  b('Povestește un film celebru în cinci cuvinte.', 'Tell a famous film in five words.'),
  b('Scrie titlul autobiografiei tale.', 'Write the title of your autobiography.'),
  b('Inventează o sărbătoare nouă și spune cum se celebrează.', 'Invent a new holiday and how it is celebrated.'),
  b('Descrie mâncarea preferată fără să-i spui numele.', 'Describe your favourite food without naming it.'),
  b('Scrie un mesaj de motivare pentru luni dimineață.', 'Write a motivational message for Monday morning.'),
  b('Inventează un cuvânt nou și definiția lui.', 'Invent a new word and its definition.'),
  b('Descrie vremea de azi ca un prezentator dramatic.', 'Describe today’s weather like a dramatic presenter.'),
  b('Spune un fapt amuzant despre tine pe care puțini îl știu.', 'Share a funny fact about you that few people know.'),
  b('Scrie o recenzie de cinci stele pentru patul tău.', 'Write a five-star review of your bed.'),
  b('Alege-ți o melodie-temă pentru restul săptămânii.', 'Pick a theme song for the rest of the week.'),
  b('Descrie-te în stilul unei prognoze meteo.', 'Describe yourself as a weather forecast.'),
  b('Inventează sloganul unei aplicații pentru plante.', 'Invent a slogan for a plant-care app.'),
  b('Trimite trei emoji care descriu conversația de până acum.', 'Send three emoji that sum up this conversation so far.'),
]);

const mystery = Object.freeze([
  b('Inventați împreună numele unei trupe și titlul primei piese.', 'Invent a band name and the title of its first song together.'),
  b('Scrieți pe rând câte o propoziție despre un robot care se pierde într-o bibliotecă.', 'Take turns writing a sentence about a robot lost in a library.'),
  b('Construiți împreună meniul unui restaurant imposibil.', 'Build the menu of an impossible restaurant together.'),
  b('Alegeți trei obiecte pentru o insulă pustie, câte unul pe rând.', 'Pick three objects for a desert island, one each in turn.'),
  b('Inventați regulile unui sport nou.', 'Invent the rules of a brand-new sport.'),
  b('Planificați o vacanță de trei zile cu buget zero.', 'Plan a three-day holiday on a zero budget.'),
  b('Creați un personaj de desen animat: nume, putere, slăbiciune.', 'Create a cartoon character: name, power, weakness.'),
  b('Scrieți împreună o scrisoare către voi peste zece ani.', 'Write a letter together to yourselves ten years from now.'),
  b('Inventați un festival: nume, oraș, primul artist.', 'Invent a festival: name, city, first act.'),
  b('Alcătuiți un playlist de cinci melodii pentru o călătorie.', 'Build a five-song road-trip playlist.'),
  b('Descrieți casa visurilor, câte o cameră pe rând.', 'Describe a dream house, one room each in turn.'),
  b('Inventați o aplicație care ar rezolva o problemă mică de zi cu zi.', 'Invent an app that fixes a small everyday problem.'),
  b('Creați o rețetă din ingredientele din frigiderul fiecăruia.', 'Create a recipe from what is in each of your fridges.'),
  b('Dați un nume și o poveste unei stele noi.', 'Name a new star and give it a story.'),
  b('Inventați motto-ul unei echipe formate din voi doi.', 'Invent the motto of a team made of you two.'),
]);

const story = Object.freeze([
  b('În gară, ultimul tren avea o singură destinație pe afișaj: Ieri.', 'At the station, the last train had only one destination on its display: Yesterday.'),
  b('În buzunarul unei haine vechi era o hartă desenată pe un bilet de cinema.', 'Inside the pocket of an old coat was a map drawn on a cinema ticket.'),
  b('Farul aflat în mijlocul orașului s-a aprins pentru prima dată în ani.', 'The lighthouse in the middle of town lit up for the first time in years.'),
  b('Pisica vecinului a adus acasă o cheie de aur.', 'The neighbour’s cat came home with a golden key.'),
  b('Ascensorul a oprit la etajul 13, deși clădirea avea doar 12.', 'The lift stopped at floor 13, though the building had only 12.'),
  b('Într-o dimineață, toate ceasurile din oraș arătau aceeași oră greșită.', 'One morning, every clock in town showed the same wrong time.'),
  b('O scrisoare fără expeditor a sosit cu zece ani întârziere.', 'A letter with no sender arrived ten years late.'),
  b('Radioul vechi din pod a început să transmită vremea de mâine.', 'The old radio in the attic started broadcasting tomorrow’s weather.'),
  b('Pe plajă, valurile au adus o sticlă cu un mesaj în română.', 'The waves brought a bottle with a message in your language.'),
  b('Robotul de bucătărie a refuzat să facă clătite fără o explicație.', 'The kitchen robot refused to make pancakes without an explanation.'),
  b('În parc, o bancă avea gravat numele tău și data de mâine.', 'A park bench had your name carved on it, with tomorrow’s date.'),
  b('Toți porumbeii din piață au zburat deodată spre același balcon.', 'Every pigeon in the square flew at once towards the same balcony.'),
]);

// Discovery guess game. Labels mirror frontend/discovery/discovery.model.mjs.
const GUESS_FACTS = Object.freeze({
  birthDate: { question: b('Câți ani am?', 'How old am I?') },
  hobby: { question: b('Ce hobby îmi place?', 'What hobby do I enjoy?') },
  music: { question: b('Ce muzică îmi place?', 'What music am I into?') },
  weekend: { question: b('Cum arată weekendul meu ideal?', 'What is my ideal weekend?') },
  place: { question: b('Unde îmi place să evadez?', 'Where do I like to escape?') },
  drink: { question: b('Ce beau într-o pauză?', 'What is my break-time drink?') },
});
const GUESS_LABELS = Object.freeze({
  reading: b('Lectură', 'Reading'), music: b('Muzică', 'Music'), gaming: b('Jocuri', 'Gaming'), cooking: b('Gătit', 'Cooking'),
  sport: b('Sport', 'Sport'), art: b('Artă', 'Art'), nature: b('Natură', 'Nature'), photography: b('Fotografie', 'Photography'),
  pop: b('Pop', 'Pop'), rock: b('Rock', 'Rock'), jazz: b('Jazz', 'Jazz'), electronic: b('Electronică', 'Electronic'),
  hiphop: b('Hip-hop', 'Hip-hop'), classical: b('Clasică', 'Classical'), folk: b('Folk', 'Folk'), mixed: b('Un mix', 'A mix'),
  outdoors: b('În natură', 'Outdoors'), friends: b('Cu prietenii', 'With friends'), quiet: b('Liniște acasă', 'Quiet time at home'),
  exploring: b('Explorând', 'Exploring'), creative: b('Creând ceva', 'Creating something'), spontaneous: b('Fără plan', 'No plans'),
  mountains: b('Munte', 'Mountains'), sea: b('Mare', 'Seaside'), forest: b('Pădure', 'Forest'), city: b('Oraș', 'City'),
  countryside: b('La țară', 'Countryside'), coffee: b('Cafea', 'Coffee'), tea: b('Ceai', 'Tea'), water: b('Apă', 'Water'),
  juice: b('Suc', 'Juice'), cocoa: b('Cacao', 'Cocoa'),
  'age-18-24': b('18–24 de ani', '18–24'), 'age-25-34': b('25–34 de ani', '25–34'),
  'age-35-44': b('35–44 de ani', '35–44'), 'age-45-plus': b('45+ ani', '45+'),
});
const AGE_BUCKETS = Object.freeze(['age-18-24', 'age-25-34', 'age-35-44', 'age-45-plus']);
function ageBucket(years) {
  if (!Number.isInteger(years) || years < 18) return null;
  return years < 25 ? AGE_BUCKETS[0] : years < 35 ? AGE_BUCKETS[1] : years < 45 ? AGE_BUCKETS[2] : AGE_BUCKETS[3];
}

module.exports = { decks: Object.freeze({ preferences, scenarios }),
  challenges: Object.freeze({ truth, dare, mystery, story }), GUESS_FACTS, GUESS_LABELS, AGE_BUCKETS, ageBucket };

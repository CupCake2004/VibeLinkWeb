# Neural Network — modul web

Demo procedural inspirat de referința vizuală: filamente albastre, nuclee luminoase, impulsuri și bloom. Referința nu este inclusă în pachet. Nu este o simulare biologică sau un model de machine learning.

## Pornire

Ai nevoie de Node.js 22 sau mai nou. Din acest director:

```sh
npm start
```

Deschide http://127.0.0.1:4178. Dependențele de browser sunt deja incluse în `vendor/dependencies.js`; demo-ul nu încarcă CDN-uri și nu necesită instalare npm pentru pornire. Deschiderea HTML prin `file://` nu este suportată de modulele ES.

## Integrare

Modulul este păstrat în `frontend/analytics/neural`, iar ecranul Analytics îl încarcă direct. Într-o altă pagină gazdă:

```html
<link rel="stylesheet" href="/analytics/neural/neural.css">
<section id="visual" class="neural-scene" style="height:560px">
  <h1>Titlul paginii</h1>
</section>
<script type="module">
  import { mount } from '/analytics/neural/index.js';
  const scene = mount(document.querySelector('#visual'), {
    seed: 281746481, density: 0.8, glow: 1.05, speed: 0.65,
    quality: 'auto', interactive: true,
  });
  // scene.update({ glow: 1.2 });
  // scene.pause(); scene.play(); scene.resize();
  // La eliminarea componentei din aplicație: scene.destroy();
</script>
```

Elementul gazdă trebuie să aibă o înălțime nenulă și clasa `neural-scene`. Interfața rămâne HTML, deasupra canvasului. Importurile relative permit mutarea întregului director.

## API și parametri

`mount(element, options)` returnează `update`, `pause`, `play`, `resize`, `getState`, `destroy`. O a doua montare pe același element distruge instanța anterioară. `destroy()` oprește RAF, observatorii și evenimentele și eliberează resursele GPU.

| Opțiune | Implicit | Interval |
|---|---|---|
| seed | 281746481 | întreg unsigned 32-bit |
| density | 0.8 | 0.2–1.5 |
| glow | 1.05 | 0–2 |
| speed | 0.65 | 0–2; zero îngheață animația |
| quality | auto | auto / high / low |
| interactive | true | iluminare la cursor |

`neural:change` este emis pe gazdă când starea se schimbă; `event.detail` conține starea. `neural:error` semnalează inițializarea eșuată. `getState().supported` indică dacă randarea este disponibilă. Pentru seed identic, configurație și profil de calitate identice, traseele sunt reproductibile.

## Structură

```text
index.js        montare, stare, evenimente și curățare
config.js       parametri și pozițiile centrelor
generate.js     PRNG, curl noise, integrare midpoint/RK2, Catmull–Rom
geometry.js     filamente grupate și halouri instanțiate
materials.js    GLSL pentru pulsații, lumină și interacțiune
renderer.js     cameră ortografică, Three.js, bloom, OutputPass
animation.js    un singur requestAnimationFrame
quality.js      bugete desktop/mobil și adaptare la randare lentă
neural.css      stiluri izolate pentru modul
index.html      demo autonom
demo.js/css     comenzile și aspectul paginii demo
poster.svg      rezervă statică generată din aceleași trasee
vendor/         dependențe compilate, fără apeluri CDN
licenses/       licențe MIT pentru Three.js și simplex-noise
tests/          invarianta geometriei, seed și bugetele de calitate
tools/          server local, compilare și generarea posterului
```

Datele sunt păstrate în `Float32Array` și `Uint32Array`: poziții, lungimi cumulative, intensități, faze/viteze și offseturi per fir. Geometria este calculată la montare sau la schimbarea densității, seedului ori calității. În animație se actualizează timpul shaderului.

Profilul high folosește 1000 × density filamente și 88 segmente/fir; low folosește 370 × density și 48 segmente/fir. Pixel ratio este limitat la 1.5, respectiv 1.25. În modul auto se reduce calitatea după două ferestre consecutive de randare lentă. FPS-ul depinde de GPU, suprafața canvasului și browser; nu este garantat.

Animația se oprește când pagina este ascunsă sau scena iese din viewport. Preferința `prefers-reduced-motion` pornește scena în pauză. Butonul Pornește poate activa explicit mișcarea. Lipsa WebGL2 afișează posterul; comenzile demo devin inactive. Pierderea contextului GPU afișează posterul până la restaurare.

Această versiune folosește fire de un pixel de randare și halouri din triunghiuri. Benzile groase pentru fire și un graf semantic de noduri/conexiuni sunt extensii viitoare, nu funcții implementate.

## Dezvoltare și verificare

```sh
npm ci --ignore-scripts
npm run build
node tools/poster.mjs
npm test
```

Versiuni fixate: Three.js 0.186.1, simplex-noise 4.0.3, esbuild 0.25.10. `package-lock.json` fixează și dependențele tranzitive. Testele rulează și fără instalare, folosind bundle-ul inclus.

Pentru distribuire statică sunt suficiente fișierele JS/CSS de la rădăcină, HTML, `poster.svg`, `vendor/`, `licenses/` și acest README. Nu publica `node_modules`. Pentru Firebase în proiectul existent se publică sub `/analytics/neural/`; nu sunt necesare modificări la Functions, Firestore sau autentificare.

Documentație: https://threejs.org/docs/ și https://github.com/jwagner/simplex-noise.js

# Mafija: projekto kontekstas

Lietuviškas mafijos žaidimas šeimai. Su vartotoju bendrauk **lietuviškai** ir be techninio žargono. Taisyklės, paleidimo žingsniai ir failų aprašymas yra `README.md`.

## Kas sutarta su vartotoju
- Žais apie 7 suaugę žmonės, maišyti iPhone ir Android, kiekvienas savo telefonu, visi viename kambaryje.
- Be App Store ir Google Play: puslapis per GitHub Pages, ryšys per Firebase (Realtime Database ir anoniminis prisijungimas). Firebase Hosting nenaudojamas.
- Naktis klasikinė: visi užsimerkia, vedėjo balsas vaidmenis kelia paeiliui, kad mafija galėtų tartis ženklais. Siūlytas variantas „visi spaudžia vienu metu“ atmestas.
- Iškritusiojo vaidmuo atskleidžiamas. Iškritusio daktaro ar detektyvo vedėjas nebekviečia.
- Detektyvas nesužino, kas mafija: naktį gali įtarti žaidėją, ryte šis teisinasi, o visi balsuoja, ar jį paleisti, ar uždaryti (iškrenta). Lemia dauguma, per lygiąsias – detektyvo balsas.
- Mafijos susipažinimo nėra: bendrininkai matomi vaidmens kortelėje. Mafija žudo jau nuo pirmos nakties (jungiklis tam svarstytas ir atmestas).
- Mažiausiai 4 žaidėjai. Dieną galima balsuoti „už nieką“.
- Vedėjo balsas nesako „pažiūrėkite į telefonus“; rytas pradedamas „Visi atsikelia“.
- Diskusijos metu savo vaidmens pasižiūrėti negalima, tik partijos pradžioje.
- Vaidmenų skaičių nustato kūrėjas laukiamajame (prisimenama jo telefone), miestiečiai yra likę žaidėjai. Keli detektyvai naktį turi sutarti, o per lygiąsias lemia jų dauguma; keli daktarai saugo atskirai (šias dalis pridėjo Claude).
- Kol kas tik mafija, daktaras, detektyvas ir miestiečiai. Kiti vaidmenys galbūt vėliau.
- Vedėjo balsas: Reginutė (11 iš 12 palygintų), be aido.
- Vartotojo neprašyta, pridėjo Claude: po balsavimo rodoma, kas už ką balsavo.

## Būsena (2026-12-23)
- [x] Žaidimas parašytas, `npm test` ir visos partijos testas (`npm run e2e`) praeina.
- [x] Firebase projektas `mafija-3194d`: duomenų bazė, taisyklės iš `database.rules.json`, Anonymous prisijungimas.
- [x] `js/config.js` užpildytas `firebaseConfig` reikšmėmis (su `databaseURL`).
- [x] GitHub Pages įjungtas: `main`, `/ (root)`. Adresas: https://liutauraskiudys-ship-it.github.io/mafija/
- [ ] Išbandyta tikruose iPhone ir Android telefonuose. Ypač balsas per iPhone, ekrano užrakinimas ir grįžimas į žaidimą.

Pirma patikrink, kas iš to jau padaryta, ir pažymėk čia.

## Svarbu keičiant kodą
- GitHub Pages leidžia naršyklei failus laikyti 10 min. Todėl `index.html` prieš paleisdamas juos patikrina iš naujo (naują js failą įrašyk į sąrašą), o pakeitus etapus ar ekranus reikia padidinti `VERSION` faile `js/engine.js`. Senas kodas nepažįstamą etapą rodo kaip „Užsimerk“.
- Telefono ekranas neturi išduoti vaidmens: visų „užsimerk“ ekranai vienodi, vaidmens kortelė visiems vienos spalvos ir matoma tik laikant pirštą.
- Slapti duomenys rašomi tik į `secret/{uid}`. Pakeitus `database.rules.json`, taisykles reikia iš naujo įkelti Firebase konsolėje, o `npm run e2e` tikrina, ar nepavyksta sukčiauti.
- Emuliatoriuje duomenų bazės vardas turi baigtis `-default-rtdb`, kitaip taisyklės netaikomos ir testas klaidingai viską leidžia.
- Žaidimą suka lobby kūrėjo telefonas (`js/host.js`). Jam atsijungus partija laukia.
- Naujam vaidmeniui reikia: `ROLES`, `suggested`, `roleSet`, `roleProblem`, `SECONDS`, `actors`, `targets`, `nightOrder` ir `advance` faile `js/engine.js`, ekrano `js/app.js`, frazės `js/voice.js` ir `audio/`, testų.
- Puslapis be kompiliavimo. `vendor/lib.js` perkuriamas su `npm run vendor`.

## Testams kompiuteryje
Reikia Node 20+, o `npm run e2e` dar ir Java 11+. Pirmą kartą: `npm install`, tada `npx playwright install chromium`. Žaisti šeimai nieko iš to nereikia.

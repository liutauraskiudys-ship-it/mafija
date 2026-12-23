# Mafija: projekto kontekstas

Lietuviškas mafijos žaidimas šeimai. Su vartotoju bendrauk **lietuviškai** ir be techninio žargono. Taisyklės, paleidimo žingsniai ir failų aprašymas yra `README.md`.

## Kas sutarta su vartotoju
- Žais apie 7 suaugę žmonės, maišyti iPhone ir Android, kiekvienas savo telefonu, visi viename kambaryje.
- Be App Store ir Google Play: puslapis per GitHub Pages, ryšys per Firebase (Realtime Database ir anoniminis prisijungimas). Firebase Hosting nenaudojamas.
- Naktis klasikinė: visi užsimerkia, vedėjo balsas vaidmenis kelia paeiliui, kad mafija galėtų tartis ženklais. Siūlytas variantas „visi spaudžia vienu metu“ atmestas.
- Vaidmenys visada slepiami iki partijos pabaigos (jungiklis tam svarstytas ir atmestas), bendrininkus mato tik mafija. Iškritusį daktarą ar detektyvą vedėjas vis tiek kviečia ir laukia 8–20 s, o vaidmuo į `public` nesiunčiamas.
- Detektyvas klasikinis: naktį patikrina žaidėją ir pamato „mafija“ arba „ne mafija“ (ne tikslų vaidmenį). Ryte apie tai nieko nerodoma. Buvo išbandytas viešas rytinis teisinimasis, bet jis išduodavo, ar detektyvas gyvas, todėl išimtas.
- Septyniems: 2 mafijos, 1 detektyvas, 1 daktaras. Du daktarai atmesti, nes pakaitomis saugotų prisipažinusį detektyvą.
- Mafijos susipažinimo nėra: bendrininkai matomi vaidmens kortelėje. Mafija žudo jau nuo pirmos nakties (jungiklis tam svarstytas ir atmestas).
- Iš sportinės mafijos paimta: iškritusiojo paskutinis žodis (30 s) ir kandidatų pasiteisinimas per lygiąsias (po 30 s). Baigti anksčiau gali kalbantysis arba kūrėjas. Per antras lygiąsias niekas neiškrenta (Claude siūlymas).
- Mažiausiai 4 žaidėjai. Dieną galima balsuoti „už nieką“.
- Vedėjo balsas nesako „pažiūrėkite į telefonus“; rytas pradedamas „Visi atsikelia“.
- Diskusijos metu savo vaidmens pasižiūrėti negalima, tik partijos pradžioje.
- Vaidmenų skaičių nustato kūrėjas laukiamajame (prisimenama jo telefone), miestiečiai yra likę žaidėjai. Keli detektyvai tikrina, o keli daktarai saugo atskirai (šias dalis pridėjo Claude).
- Kol kas tik mafija, daktaras, detektyvas ir miestiečiai („Civilis“ išbandytas ir atmestas). Kiti vaidmenys galbūt vėliau.
- Vedėjo balsas: Reginutė (11 iš 12 palygintų), be aido.
- Dizainas (vartotojo patvirtintas palyginus su senu): fone tas pats senamiestis vakare (laukiant), naktį ir ryte, žuvusįjį praneša laikraštis „Miesto rytas“. Žaidėjo spalva parenkama pagal eilę, su vaidmeniu nesusijusi. „Užsimerk“ ekranas lieka juodas, kad nešviestų.
- Mirties istorijos (vartotojo idėja, tik tekstu): nužudytam naktį – kaip mafija nužudė ar kur rastas kūnas, išbalsuotam – mirties bausmė. Trumpos, tiesios ir tikroviškos, kaip kriminalinėse naujienose. Pirmas variantas su juokeliais ir perkeltinėmis prasmėmis atmestas, istorinių paaiškinimų („taip bausdavo…“) taip pat nereikia. Neužsimena apie vaidmenį ir nevartoja „jis“ ar „ji“. Nesikartoja, kol neparodytos visos.
- Po balsavimo rodomas tik balsų skaičius. Kas už ką balsavo, nerodoma ir į `public` nesiunčiama (vartotojo sprendimas).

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

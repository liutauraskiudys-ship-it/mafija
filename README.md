# Mafija

Lietuviškas mafijos žaidimas šeimai. Kiekvienas žaidžia savo telefonu (iPhone ar Android), o vedėją atstoja lobby kūrėjo telefonas. Nieko diegti nereikia: užtenka nuorodos.

## Taisyklės

Kiek bus mafijos, daktarų ir detektyvų, prieš partiją nustato kūrėjas. Daktarų ir detektyvų gali ir nebūti, o mafijos turi būti bent vienas ir mažiau nei kitų. Visi likę žaidėjai yra miestiečiai. Siūlomas skaičius:

| Žaidėjų | Mafija | Daktaras | Detektyvas | Miestiečiai |
|---|---|---|---|---|
| 4–6 | 1 | 1 | 1 | 1–3 |
| 7–9 | 2 | 1 | 1 | 3–5 |
| 10–12 | 3 | 1 | 1 | 5–7 |

- **Naktis:** jau nuo pirmos nakties mafija renkasi auką, daktaras saugo, detektyvas ką nors patikrina. Mafijos nariai savo bendrininkus mato vaidmens kortelėje. Jie turi patvirtinti tą patį žaidėją, kitaip niekas nežūsta.
- **Daktaras** gali saugoti save, bet ne tą patį žmogų dvi naktis iš eilės. Keli daktarai saugo atskirai.
- **Detektyvas** kasnakt patikrina vieną žaidėją ir tik savo telefone pamato, ar tai mafija. Dieną pats nusprendžia, ar apie tai sakyti. Keli detektyvai tikrina atskirai.
- **Savo vaidmenį** pamatyti galima tik partijos pradžioje.
- **Diena:** 3 minutės diskusijai, tada balsavimas. Galima nebalsuoti už nieką: jei tokių balsų bent tiek pat, kiek pirmaujančiojo, niekas neiškrenta. Per lygiąsias kandidatai paeiliui teisinasi po 30 sekundžių ir balsuojama dar kartą, o per antras lygiąsias niekas neiškrenta.
- **Mirties istorijos:** ryte ir po balsavimo trumpai aprašoma, kaip žaidėjas žuvo: nuo mafijos rankos ar įvykdžius miesto nuosprendį. Aprašymas išgalvotas ir nieko nesako apie vaidmenį.
- **Paskutinis žodis:** nužudytas ar išbalsuotas žaidėjas dar gali kalbėti 30 sekundžių, jei partija tuo nesibaigė.
- **Vaidmenys** parodomi tik partijos pabaigoje. Iki tol bendrininkus žino tik mafija. Vedėjas naktį kviečia ir iškritusį daktarą ar detektyvą: kurį laiką palaukia (kaskart skirtingai), lyg kas nors rinktųsi.
- **Miestas laimi**, kai iškrenta visa mafija. **Mafija laimi**, kai jos lieka tiek pat, kiek kitų, arba daugiau.

## Paleidimas

### 1. Firebase projektas
[console.firebase.google.com](https://console.firebase.google.com) (mygtukų pavadinimai gali šiek tiek skirtis):
1. Sukurk projektą. „Google Analytics“ nereikia, nemokamo „Spark“ plano užtenka.
2. **Realtime Database** → *Create database* → Belgija (europe-west1) → *locked mode*.
3. Skiltyje **Rules** ištrink viską, įklijuok `database.rules.json` turinį ir spausk *Publish*.
4. **Authentication** → *Sign-in method* → įjunk **Anonymous**.

### 2. Projekto duomenys
*Project settings* → *Your apps* → `</>` (Web) → užregistruok programėlę. Parodytas `firebaseConfig` reikšmes perkelk į `js/config.js`. Jos nėra slaptos.

### 3. GitHub Pages
Repozitorijoje: *Settings* → *Pages* → *Deploy from a branch* → `main`, `/ (root)`. Po kelių minučių žaidimas bus adresu `https://VARDAS.github.io/REPOZITORIJA/`.

## Kodas

- `js/engine.js` – taisyklės ir etapų trukmės (`SECONDS`), vaidmenys (`ROLES`, `suggested`, `roleProblem`)
- `js/host.js` – vedėjas, veikia tik kūrėjo telefone
- `art/` – miesto piešiniai fonui, kuriami su `tools/art.py`
- `js/stories.js` – mirties istorijos, jas galima laisvai keisti ir pridėti savo
- `js/net.js` – Firebase ryšys, `js/app.js` – ekranai, `js/voice.js` – balsas
- `audio/` – vedėjo frazės. Galima pakeisti savo įrašais tais pačiais failų pavadinimais.
- `tools/` – testas, balso generavimas ir bibliotekos surinkimas
- `vendor/lib.js` – Firebase SDK ir `qrcode-generator` viename faile

Testai: `npm test` (taisyklės), `npm run e2e` (visa partija 7 naršyklėse)

Vedėjo balsas sugeneruotas dirbtinio intelekto: Piper balsas „lt_LT-reginute1-medium“, sukurtas iš Vilniaus universiteto LIEPA garsyno (CC BY 4.0). Šriftas: Sofia Sans (SIL OFL). Firebase SDK: Apache 2.0, qrcode-generator: MIT.

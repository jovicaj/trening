# Trening

Lična web aplikacija (PWA) za program treninga i dnevnik serija. Radi offline na iPhoneu, podaci ostaju samo na telefonu, a hosting na GitHub Pages je besplatan.

## Šta ti treba

- Node.js 20 ili noviji (preporučeno 22) i git
- GitHub repozitorij sa **Settings → Pages → Source: GitHub Actions**

## Lokalno pokretanje

```bash
npm install
npm test          # testovi progresije i provjera bloka
npm run dev       # dev server, adresa se ispiše u terminalu
```

`npm run dev` sluša i na lokalnoj mreži, pa app možeš otvoriti i sa telefona na istom WiFi-ju (adresa tipa `http://192.168.x.x:5173`). Service worker i instalacija na početni ekran rade tek na objavljenoj verziji.

## Objava

```bash
git init
git add .
git commit -m "Trening v0.1"
git branch -M main
git remote add origin https://github.com/<korisnik>/<repo>.git
git push -u origin main
```

Na GitHubu, u kartici **Actions**, pokrene se workflow "Deploy na GitHub Pages" (testovi, build, objava). Kad pozeleni, app je na `https://<korisnik>.github.io/<repo>/`.

Na iPhoneu: otvori adresu u Safariju, **Share → Add to Home Screen**. Od tada otvaraj app samo preko ikone.

Svaki sljedeći `git push` na `main` objavljuje novu verziju. Telefon je preuzme pri sljedećem otvaranju aplikacije uz internet. Ako ne vidiš promjenu, zatvori app (prevuci je iz app switchera) i otvori ponovo.

## Kako se koristi

**Početni ekran** pokazuje tekuću sedmicu bloka, ciljani RIR za glavne vježbe i dane. Dani A, B i C su ključni; D i E su opcioni. Kad završiš sva tri ključna treninga, pojavi se dugme za prelazak na sljedeću sedmicu. Sedmicu možeš ručno promijeniti u podešavanjima (npr. nakon pauze).

**Trening:**

- Svaka vježba ima ciljane serije, raspon ponavljanja i RIR (ponavljanja u rezervi: RIR 2 znači da si mogao još dva).
- Velika kilaža je prijedlog. Redovi su predpopunjeni; promijeni šta treba i potvrdi sa ✓. Istaknuto dugme je sljedeća serija.
- Nakon serije kreće tajmer odmora. Tajmer pamti vrijeme završetka, pa je tačan i nakon zaključavanja ekrana.
- **Upisuj iskren RIR.** Na osnovu njega se računaju kilaže za sljedeće sedmice.
- **Zamijeni** nudi vježbe sa istim efektom na drugoj opremi. "Samo danas" važi za ovaj trening, "Do kraja bloka" za sve naredne.
- **Kasnije** pomjera vježbu (ili cijeli superset) na kraj treninga, kad je stanica zauzeta.
- **Poništi** briše pogrešno upisanu seriju.

**Progresija:**

- Glavne vježbe (čučanj, deadlift, bench snaga): procijenjeni maksimum iz prošlog treninga i ciljani RIR ove sedmice daju novu kilažu.
- Ostale vježbe: dvostruka progresija. Kad sve serije dođu do vrha raspona, sljedeći put ide +2,5 kg (gornji dio), +5 kg (noge) ili sljedeća bučica.
- Alternativa koju nisi radio dobija procjenu preko odnosa sa primarnom vježbom, ili traži da odabereš kilažu prvom serijom.
- Deload sedmica: pola serija, RIR 4, lakše kilaže. Deload se ne računa u istoriju za progresiju.

Koraci kilaže po opremi su u `src/lib/progression.ts` (`WEIGHT_STEP`). Ako bučice u tvojoj teretani idu po 2,5 kg, promijeni tu vrijednost.

## Podaci i backup

Sve je u IndexedDB bazi u Safariju na telefonu. Ako obrišeš app sa početnog ekrana, brišu se i podaci.

**Podešavanja → Izvezi podatke** pravi JSON fajl sa svim treninzima i otvara share sheet (Sačuvaj u Fajlove, pošalji...). Isti fajl se može vratiti preko **Uvezi novi blok ili backup**.

## Novi blok

1. Na kraju bloka: Podešavanja → Izvezi podatke.
2. Pošalji fajl Claudeu na analizu.
3. Dobijeni JSON novog bloka uvezi preko Podešavanja → Uvezi novi blok ili backup.

Stari blok i sva istorija ostaju u bazi; progresija u novom bloku koristi istoriju vježbi koje se ponavljaju.

## Struktura

```
src/
  data/block-01.json      prvi blok (učitava se pri prvom pokretanju)
  types.ts                tipovi bloka i zapisa u bazi
  db.ts                   Dexie (IndexedDB) šema
  lib/progression.ts      RIR, deload, prijedlog kilaže
  lib/session.ts          treninzi, serije, zamjene, redoslijed, import bloka
  lib/blockValidation.ts  provjera JSON-a bloka
  lib/backup.ts           izvoz i uvoz
  lib/timer.ts            tajmer odmora
  components/             ekrani: Home, Workout, SlotView, SetRow, SwapSheet, Settings
.github/workflows/deploy.yml
```

## Format bloka

```jsonc
{
  "schemaVersion": 1,
  "id": "B02",                       // jedinstven za svaki blok
  "name": "Blok 2: ...",
  "weeks": 6,
  "rirByWeek": [3, 2, 2, 1, 1, 4],   // po jedan broj za svaku sedmicu
  "deloadWeek": 6,
  "deload": { "setsFactor": 0.5, "loadFactor": 0.9, "rir": 4 },
  "exercises": {
    "back_squat": {
      "name": "Čučanj",
      "equipment": "barbell",        // barbell | dumbbell | machine | cable | bodyweight | cardio
      "region": "lower",             // upper | lower | core | cardio
      "load": "external",            // external | added | none | cardio
      "cues": ["..."],
      "unilateral": "po nozi"        // opciono
    }
  },
  "days": [
    {
      "id": "A", "name": "Dan A", "focus": "...",
      "priority": true, "weekday": 1, "color": "red", "minutes": 55,
      "slots": [
        {
          "id": "A1",                // jedinstven u cijelom bloku
          "group": "1",              // opciono: isti group = superset
          "sets": 4, "reps": [5, 5],
          "rir": "wave",             // broj ili "wave" (prati rirByWeek)
          "rest": 180,               // sekunde
          "progression": "e1rm",     // e1rm | double
          "primary": "back_squat",
          "alternatives": [{ "id": "hack_squat" }, { "id": "db_bench_press", "ratio": 0.38 }],
          "start": { "weight": 77.5 },
          "amrapWeek": 5,            // opciono
          "minutes": [35, 45]        // samo za cardio
        }
      ]
    }
  ]
}
```

`npm test` provjerava `block-01.json`. Ista provjera se radi i pri uvozu bloka u aplikaciji.

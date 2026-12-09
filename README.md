# Šípky Pro – čistá nová verzia

Táto vetva je samostatný začiatok novej aplikácie. Produkčná vetva `main` a pôvodný Supabase projekt zostávajú nedotknuté.

## Zásady obnovy

- VAM TAXI je samostatný projekt a nesmie sa meniť.
- Pôvodný Šípky Pro sa zachová ako záloha; nič z neho sa nenasadzuje do novej verzie bez samostatného preskúmania.
- Nová aplikácia používa vlastné databázové prostredie. Nikdy sa nepripája na Supabase projektu VAM TAXI.
- Každá súťaž bude mať vlastnú konfiguráciu pravidiel, herného režimu a formátu.
- Zmeny sa najskôr vyvíjajú a testujú na tejto vetve.

## Technológie

- React 18 + Vite
- Supabase bude pripojený až po vytvorení samostatného projektu a overení jeho identifikátora.
- PWA / responzívne rozhranie pre web, Android, iPhone a tablet.

## Prvý implementovaný základ

- Nová navigácia a responzívne aplikačné rozhranie.
- Samostatný X01 engine pre 2 až 8 hráčov.
- 301, 501, 701 a 901.
- Double Out a Straight Out.
- Striedanie hráčov, bust, ukončenie hry a vrátenie posledného zápisu.
- Základné automatizované testy herného jadra.

## Spustenie

```bash
npm install
npm test
npm run build
```

## Zatiaľ nepripojené

- Supabase autentifikácia a databáza.
- Trvalé ukladanie hráčov, zápasov a turnajových registrácií.
- Produkčné nasadenie a mobilné balíky.

Tieto časti sa doplnia až po vytvorení a potvrdení samostatného backendového projektu.

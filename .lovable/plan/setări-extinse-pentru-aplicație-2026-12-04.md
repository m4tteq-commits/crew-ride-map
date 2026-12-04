# Setări extinse pentru aplicație

Un ecran „Setări” complet (deschis din meniul „⋯” și din profil), împărțit în secțiuni. Toate setările rămân salvate pe telefon.

## 1. Precizie GPS
- Mod precizie: **Economie baterie** / **Echilibrat** (implicit) / **Precizie maximă**.
- Precizie minimă acceptată (10–100 m, implicit 30 m) — punctele mai imprecise sunt ignorate.
- Netezire viteză: Oprit / Ușor / Puternic.
- Prag „oprit” (1–10 km/h, implicit 3).
- Frecvența trimiterii poziției: Automat (după viteză) / 2 s / 5 s / 10 s.

## 2. Hartă
- Stil hartă (Întunecat / Luminos / Satelit / Străzi), vedere 3D, rotire hartă după direcția de mers, urmărire automată a poziției mele, zoom automat pe tot grupul.
- Unități: km/h sau mph, km sau mile.
- Afișează sau ascunde traseele celorlalți membri.

## 3. Cursă
- Oprire automată după inactivitate: 5 / 10 / 20 min / niciodată.
- Rază de sosire la destinație (50–500 m).
- Ecran mereu aprins în timpul cursei.
- Salvează sau nu cursele în istoric.

## 4. Alerte și notificări
- Alertă de viteză + limită (existente), sunet și/sau vibrație.
- Notificări pentru: mesaje rapide, schimbări de traseu, prieten ajuns la destinație, prieten intrat live.

## 5. Confidențialitate
- Ascunde viteza mea (existent).
- Ascunde poziția exactă (arată doar aproximativ, ~500 m).
- Ascunde-mă când nu conduc.

## 6. General
- Butonul „Resetează la valorile implicite”.

## Detalii tehnice
- Modul nou `src/lib/settings.ts`: tipul `AppSettings`, valori implicite, `useSettings()` hook peste `getPref/setPref` (localStorage), cu eveniment pentru sincronizare între componente.
- `geo.ts`: pragurile devin parametri (implicit actualele constante); `isPlausibleFix`, `smoothSpeed`, `writeIntervalMs` primesc opțiuni; teste noi în `geo.test.ts` pentru fiecare prag configurabil.
- `useGeolocation`: `enableHighAccuracy`/`maximumAge` după modul de precizie.
- `SettingsDialog.tsx` înlocuiește `DriveSettingsDialog`, cu secțiuni (Accordion), Slider/Select/Switch.
- `Drive.tsx`/`LiveMap.tsx` citesc setările (unități, rotire, urmărire, auto-stop, notificări, poziție aproximativă — rotunjită înainte de scriere în baza de date).
- Fără modificări în baza de date.

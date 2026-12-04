# Drive Together — îmbunătățiri finale

Aplicația are deja hartă live, traseu comun, opriri, AI, chat text/voce, clasament și setări. Planul final se concentrează pe stabilitate în condus real, claritate și finisaj.

## 1. Fiabilitate în cursă (cel mai important)
- Continuarea urmăririi cu ecranul blocat / aplicația în fundal pe telefon (urmărire în fundal pe Android/iOS), cu un mesaj clar când telefonul o oprește.
- Coadă offline: pozițiile și mesajele trimise fără semnal se păstrează și se trimit automat la revenire; indicator „Fără semnal · se trimite la reconectare".
- Reconectare automată la actualizările live după tunel / schimbare rețea, fără reîncărcarea paginii.
- Revenire la cursa în desfășurare dacă aplicația se închide accidental (cursa nu se pierde).

## 2. Navigare și sosire
- Instrucțiuni pas cu pas simple („În 300 m virează dreapta") în panoul de condus, din traseul deja calculat.
- Recalculare automată când ieși de pe traseu.
- Notificare „X a ajuns la destinație" și „X a ajuns la oprirea 2"; listă cu cine a ajuns.
- Buton „Deschide în Google Maps / Waze" pentru navigare completă.

## 3. Ecran de condus — finisaj
- Mod noapte automat (hartă și interfață întunecate după apus).
- Limită de viteză pe drumul curent lângă viteză, cu alertă opțională.
- Mesaje vocale citite automat cu voce (opțional, din Setări) în locul afișării pe ecran.
- Blocarea tastării în mișcare peste ~10 km/h, cu mesaj de siguranță.

## 4. Grup și cameră
- Invitație prin cod QR și link direct care deschide camera după conectare.
- Rol de organizator: cine creează camera poate elimina membri și bloca modificarea traseului.
- Ieșire din cameră clară și ștergerea camerei de către organizator.
- Avatar/inițiale și starea fiecărui membru (în cursă, oprit, offline) în listă.

## 5. Istoric și statistici
- Hartă cu traseul fiecărei curse în istoric, cu culori după viteză.
- Statistici personale lunare (km, timp, viteză medie) și export cursă (GPX).
- Ștergerea unei curse.

## 6. Prima utilizare și accesibilitate
- Ghid scurt la prima deschidere (3 ecrane): cameră, pornire cursă, mesaje.
- Cereri de permisiuni (locație, microfon, notificări) explicate înainte de dialogul sistemului.
- Texte mai mari opțional, contrast verificat, etichete pentru cititoare de ecran pe butoanele hărții.

## 7. Performanță și curățenie
- Împărțirea ecranului de condus în părți mai mici (ecranul principal are 660 de linii), încărcarea dialogurilor doar la deschidere.
- Reducerea redesenărilor hărții când se mișcă mulți membri.
- Ștergerea automată a mesajelor și clipurilor vocale vechi (ex. după 7 zile) pentru spațiu.
- Verificare de securitate finală și rezolvarea constatărilor rămase.

## Ordine propusă
1 → 2 → 3 → 4 → 5 → 6 → 7 (secțiunile 1–3 aduc cel mai mult în condusul real).

## Detalii tehnice
- Fundal: @capacitor-community/background-geolocation (doar în aplicația nativă; pe web se afișează avertizare).
- Coadă offline: IndexedDB/localStorage cu flush la `online` și la reabonarea canalului realtime.
- Instrucțiuni: `steps=true&voice_instructions=true` pe Mapbox Directions; deviere > 50 m → refetch prin `shouldRefetchRoute`.
- Sosire: coloană `arrived_at` / tabel `room_arrivals` cu RLS pentru membrii camerei.
- Organizator: `rooms.owner_id` există din auth.uid(); politici noi pentru eliminare membri și `route_locked`.
- Limită viteză: Mapbox `annotations=maxspeed`.
- Curățare: funcție programată (pg_cron) pentru room_messages și obiectele din storage mai vechi de 7 zile.
- Teste noi în geo.test.ts / drive-view.test.ts pentru deviere, sosire și coadă offline.

## Idei opționale
- Partajare locație live temporară cu cineva fără cont (link care expiră).
- Detectare accident (decelerare bruscă) cu alertă către grup.
- Widget / notificare permanentă cu viteza și ETA.

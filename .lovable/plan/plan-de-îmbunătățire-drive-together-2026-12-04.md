## Plan de îmbunătățire — Drive Together

Pe etape, ca să le putem aproba și testa pe rând.

### 1. Precizie GPS și viteză
- Filtrare puncte GPS slabe (precizie > 30 m ignorată) și „sărituri” imposibile.
- Netezire viteză (medie pe ultimele 3–5 citiri) ca să nu sară cifra 0 → 40 → 12.
- Sub 3 km/h afișăm 0 (eliminăm „mersul” fals când stai pe loc).
- Distanța cursei calculată doar din puncte bune → statistici mai corecte în istoric.
- Pinii prietenilor alunecă lin între poziții, în loc să sară.

### 2. Performanță și consum
- Punctele traseului trimise în pachete (la ~10 s), nu câte unul la fiecare citire.
- Trimitere poziție adaptivă: mai rar când stai, mai des la viteză.
- Rute către destinație recalculate doar când cineva s-a deplasat ~200 m sau la 30 s.
- Ecranul rămâne aprins în timpul cursei.
- Curățare automată a membrilor inactivi de peste o oră.

### 3. Aspect vizual
- Pini cu săgeată de direcție (încotro merge fiecare) și culoarea vitezei (verde/portocaliu/roșu).
- Pinul tău evidențiat cu un cerc de precizie pulsatil.
- Cartea de jos devine glisantă (restrânsă / extinsă), cu avatar, viteză, ETA și „ultima actualizare acum X s”.
- Bară de sus mai curată: nume cameră, stare conexiune, număr membri activi.
- Comutare stil hartă (întunecat / satelit / navigație) și mod 3D înclinat la condus.
- Animații ușoare la pornire/oprire cursă.

### 4. Ușurință în folosire
- Apăsare pe un prieten din listă → harta se centrează pe el.
- Partajare cameră printr-un link (deschizi linkul și intri direct).
- Notificări în aplicație: „X a pornit”, „X a ajuns la destinație”, „X a pierdut semnalul”.
- Avertizare clară când locația e refuzată, cu pașii de activare.
- Mesaj „fără conexiune” și reluare automată a trimiterii.
- Istoric: filtre pe zi/săptămână, totaluri (km, ore), ștergere cursă.

### 5. Siguranță și confidențialitate
- Oprire automată a cursei după 10 min fără mișcare.
- Opțiune „ascunde viteza mea” pentru prieteni.
- Alertă opțională la depășirea unei viteze alese.

### Detalii tehnice
- Precizie: folosim `coords.accuracy`, filtru pe viteză maximă plauzibilă între puncte, medie mobilă / filtru Kalman simplu în `useGeolocation`; teste unitare pentru filtre în `src/lib/geo`.
- Interpolare pini cu `requestAnimationFrame` în `LiveMap`; pini ca strat GeoJSON (symbol layer) în loc de markere DOM pentru multe persoane.
- `trip_points` inserate în bulk (array) cu buffer; flush la stop.
- Wake Lock API pe web, `@capacitor-community/keep-awake` pe nativ.
- Coloane noi doar unde e nevoie: `members.accuracy`, `members.hide_speed`; funcție programată de curățare membri inactivi.
- Realtime: indicator de stare a canalului și resubscribe la reconectare.
- Rute: debounce după distanță parcursă + cache pe membru.

### Idei opționale
- Chat rapid / mesaje predefinite („Opresc la benzinărie”).
- Puncte de oprire intermediare pe traseu.
- Clasament viteze / distanță pe săptămână între prieteni.

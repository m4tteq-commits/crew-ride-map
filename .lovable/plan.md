# Drive Together — hartă imersivă și ecran de condus

## Direcția vizuală
Harta devine centrul experienței, nu fundalul unei liste mari. Păstrăm tema întunecată și accentele cyan existente, cu verde pentru membri live și roșu pentru oprirea cursei. Mai mult spațiu pentru traseu, suprafețe discrete și informații ușor de citit dintr-o privire.

## 1. Harta și camera
- Hartă pe tot ecranul, inclusiv pe telefoane mici; informațiile nu acoperă pinul propriu sau traseul imediat din față.
- Încadrare care ține cont de zona ocupată de butoane și panoul inferior; recentrarea nu ascunde șoferul sub panou.
- Traseu propriu mai clar, cu contur contrastant; rutele prietenilor mai discrete, respectând setarea existentă de afișare.
- Pini mai lizibili: nume, viteză, direcție și mesaje fără suprapuneri inutile. Pulsul propriu devine mai subtil.
- Mișcări line ale hărții, fără rotiri sau înclinări suplimentare impuse peste preferințele utilizatorului.

## 2. Ecranul înainte de plecare
- Bară superioară compactă cu acces la camere, profil și starea grupului; codul camerei rămâne într-un buton mic.
- Panou inferior ancorat de marginea ecranului, nu un card mare plutitor: destinație, ETA când există, rezumatul grupului și „Pornește cursa”.
- Lista prietenilor se extinde la cerere. Fiecare rând are numele și starea pe prima linie, distanța și ETA pe a doua, fără înghesuirea etichetelor.
- Centrare, traseu și mesaj rapid rămân ușor accesibile; funcțiile secundare rămân în „Mai mult”.

## 3. Ecran dedicat în timpul cursei
- La pornirea cursei, lista se restrânge automat și harta primește mai mult spațiu. La oprire revine ecranul de pregătire.
- Viteza proprie este mare și stabilă deasupra comenzilor inferioare, nu în mijlocul hărții; respectă km/h sau mph și opțiunea de ascundere.
- Destinația, distanța rămasă și ETA sunt prezentate compact, cu prioritate pentru următoarea oprire și destinația finală acolo unde datele disponibile permit.
- Comenzi principale mari: recentrare, mesaj rapid și oprirea cursei. Oprirea rămâne imediată, fără confirmare suplimentară.
- În ecranul principal nu mai apare șirul de mesaje cu derulare orizontală; mesajele predefinite sunt accesibile printr-un panou scurt, cu ținte mari.
- Profilul, clasamentul, AI și setările nu mai concurează vizual cu informațiile cursei, dar rămân accesibile în meniul secundar.
- Fără formulare deschise automat, animații decorative persistente sau presupuneri că acest mod garantează siguranța la volan.

## 4. Stări și coerență
- Avertizările de conexiune și GPS au un spațiu dedicat, fără să acopere butoanele de sus.
- ETA apare numai când există un răspuns valid de rutare; distanța în linie dreaptă nu este prezentată ca distanță rutieră.
- Destinație absentă, grup gol și semnal pierdut au stări clare și compacte.
- Aceleași dimensiuni de comenzi, contrast și ierarhie pentru Traseu, Mesaj rapid, Setări și Profil; pe mobil, conținutul lung se derulează în interiorul panoului.
- Toate textele rămân în română. Culorile folosesc tema existentă, iar animațiile respectă preferința de mișcare redusă.

## Ce păstrăm neschimbat
Autentificarea, accesul la camere, regulile GPS, presetările, confidențialitatea, salvarea curselor, notificările, analiza utilizării și recomandările AI. Nu adăugăm navigație vocală sau instrucțiuni de viraj; acestea ar necesita o funcție separată, nu doar o schimbare vizuală.

## Detalii tehnice
- Separăm prezentarea comenzilor, rezumatului cursei și listei de membri în elemente mici, păstrând logica existentă în pagina Drive.
- LiveMap primește spațiul rezervat de interfață pentru încadrarea camerei; stilurile traseelor se refac și după schimbarea stilului hărții.
- Suprafețele, contururile și umbrele folosesc variabile HSL în tema globală și variantele componentelor existente.
- Modul de condus este legat de cursa pornită, nu de o estimare nouă a vitezei. Nu rescrie preferințele salvate pe telefon.

## Ordinea implementării și verificare
1. Restructurăm ecranul hărții și panoul grupului.
2. Introducem prezentarea dedicată cursei și adaptăm încadrarea hărții.
3. Aliniem panourile secundare și stările de avertizare.
4. Verificăm pe telefon de 382 × 679, pe un telefon mai mare și pe desktop: fără suprapuneri, hartă vizibilă, comenzi accesibile.
5. Verificăm cu un cont de test: intrare în cameră, destinație, pornire, mesaj rapid, recentrare, oprire și revenirea la lista grupului. Folosim o locație simulată pentru verificarea vizuală, nu ca dovadă de precizie GPS reală.
6. Rulăm testele relevante; adăugăm teste pentru orice regulă nouă de tranziție între pregătire și condus.

**Rezultat:** un ecran de pregătire complet și un ecran de condus mult mai aerisit, cu harta dominantă și informațiile esențiale la vedere.
# Plugina turva- ja töökindlusmuudatused

Muudatused on tehtud tükkhaaval, iga muudatuse eel varukoopia ja järel kontroll.
Eesmärk oli säilitada plugina tavaline välimus ja kasutus — turvaparandused
pidid jääma nähtamatuks ega tohtinud kasutajakogemust muuta.

## Serveripoolne failiteenindus

- Lukustuse endpoint nõuab nüüd kehtivat sessioonitokenit. Varem sai igaüks
  kõigi sessioonid tühistada.
- Eemaldatud User-Agent-põhine varujuurdepääs videonimekirjale.
  Kasutaja-agent ei ole saladus ega sobi autentimiseks.
- Teenus kuulab ainult loopback-aadressil. Väline liiklus jõuab selle juurde
  ainult tunneli või proksy kaudu.
- Token ja paroolid käivad ainult HTTP-päises. Aadressi päringuparameetreid
  (`?t=`, `?k=`) enam ei aktsepteerita, nii et vanad lingid ja logid ei kehti.
- Mängimiseks kasutatakse iga faili kohta eraldi allkirjastatud ja aeguvat
  URL-i (HMAC). Sessioonitoken aadressi sisse ei satu ja ühe faili allkiri
  ei kehti teiste failide kohta.
- Päringute kiiruse piirang (rate limit) jäi alles.

## Plugina skript

- Jupiteri baasfailid on skripti sisse liidetud snapshot'ina.
  Runtime allalaadimist ja `eval`-it enam ei kasutata ning konfiguratsioonis
  on `allowEval: false`. Baasuuendused vajavad edaspidi käsitsi uuesti
  sisse liitmist.
- `source.saveState` on õigesti defineeritud, nii et olek liigub plugina
  koopiate vahel hosti enda mehhanismi kaudu.
- Ajutise `404` vastuse korral salvestatud sessioonivõtit enam ära ei kustutata.
- Õige otsinguparool ei jõua enam ülesvoolu otsingusse edasi. Selle asemel
  kuvatakse tavaline sirvimisvaade, nii et välimus ei muutu.
- Diagnostika (loendurid ja erikäsklus) on skriptist eemaldatud.
- Plugina ikoon vahetati SVG-lt PNG-le, sest hosti pildilaadija SVG-d ei renderda.
  Ikoon asub püsival aadressil ega sõltu tunneliaadressi vahetumisest.

## Konfiguratsioon ja tunnel

- `allowUrls` ei ole enam `everywhere`, vaid konkreetne domeenide loend:
  ERR-i domeenid ja teenindava serveri tunneliaadress.
- Tunnelirestart uuendab automaatselt skripti serveriaadressi,
  konfiguratsiooni `scriptUrl`-i, versiooni, domeenikirjet ja allkirja
  ning teeb GitHubi snapshot-committi. Käsitsi allkirjastamist ei vaja.

## Saladuste hügieen

- Kood loeb saladused ainult serveri env-failidest, mitte lähtekoodist.
- Paroolimärkmik on õigustega `600` ja faili uuendav skript seab õigused
  edaspidi ka ise, ka uue faili loomisel.
- Eemaldatud on vana varukoopia, mis sisaldas kõvakodeeritud parooli.
  Muud vanad varukoopiad on korrastatud; säilinud on üks viimane
  töötav tagasipöördekomplekt.

## Teadaolevad piirangud

- Hostäpi Home-vaade ei pruugi pärast lahtilukustamist kohe värskeneda;
  usaldusväärne tee on kanali- või allikaleht.
- Pärast äpi sulgemist tuleb uuesti lahti lukustada. Tokenit ei salvestata
  tahtlikult kettale pikaajaliselt, ainult sessiooni jooksul.
- Sisse liidetud baassnapshot ei uuene ise — baasi uuendused tuleb
  käsitsi uuesti sisse liita ja skript allkirjastada.

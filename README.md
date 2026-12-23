# Grayjay-estonia
Duoplay ja err jupiter
Jupiteri url https://raw.githubusercontent.com/Mado540/Grayjay-estonia/main/JupiterConfig.json

## Go3 (Go3 Go)
- UnifiedConfig v16 lisab Go3 allika (Go3 Go tasuta kanalid ja VOD).
- Sisselogimine: Grayjay allika seaded -> Login -> logi sisse go3.ee kontoga (telefon + parool). Plugin kasutab Grayjay autentimist (refresh_token jääb Grayjay krüpteeritud salvestusse; skriptis ei ole parooli ega küpsist).
- Otse-TV: Go3 Go freemium kanalid (TV3, TV6, ETV, Kanal 2, Duo, ETV+, Kidzone Max jms).
- VOD: Go3 Go tasuta (mitte-renditavad) VOD/osa/sari; rendifilmid jäävad 403 ITEM_NOT_PAID.
- Esitus: DASH Widevine (DashWidevineSource, litsents go3.ee kaudu); Chromecast ei toeta DRM-i (nagu ERR DRM).

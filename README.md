# Candil
App para escribir libros y guiones, sin conexión: Android, web, Windows y Mac.

## Compilar
    npm install
    node build.mjs        # dist/Candil.html
    node web.mjs          # versión web en dist/web
    sh android/build.sh   # APK (necesita tu clave: ver abajo)
    sh package.sh         # todas las versiones (necesita Go)

La clave de firma no está en este repositorio. Pon tu `candil.keystore` en `android/`
y su contraseña en la variable `CANDIL_PASS` o en `android/candil.pass`. Ninguno de los dos se sube.

## Web
La carpeta `docs/` es la versión publicada con GitHub Pages.

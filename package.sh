#!/bin/sh
# Genera las cuatro versiones en dist/
set -e
cd "$(dirname "$0")"
node build.mjs
node web.mjs
rm -f dist/Candil-web.zip && (cd dist/web && zip -qr ../Candil-web.zip .)
cp dist/Candil.html desktop/
M=mac/Candil.app/Contents
(cd desktop
 CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-H windowsgui -s -w" -o ../dist/Candil.exe .
 for a in arm64 amd64; do CGO_ENABLED=0 GOOS=darwin GOARCH=$a go build -trimpath -ldflags "-s -w" -o ../$M/Resources/candil-$a .; done)
node seticon.mjs
chmod +x $M/MacOS/Candil
rm -f dist/Candil-Mac.zip && (cd mac && zip -qry ../dist/Candil-Mac.zip Candil.app)
sh android/build.sh
rm -f dist/*.idsig desktop/Candil.html dist/Candil-codigo.zip
zip -qr dist/Candil-codigo.zip src vendor build.mjs package.sh test.py test_android.py test_lib.py test_v4.py test_v5.py test_v7.py test_v8.py test_v9.py test_v10.py test_v11.py test_v12.py test_v13.py test_v14.py test_v15.py test_v16.py test_v17.py test_v18.py test_v19.py test_v20.py test_v21.py test_inicio.py test_tapa.py test_fichas.py test_red.py test_datos.py test_hilos.py test_idavuelta.py test_contraste.py test_presencia.py test_mapa3d.py test_portada.py test_tableta.py build_art.py CAMBIOS.md web.mjs notour.py seticon.mjs package.json package-lock.json desktop android build/icon* mac/Candil.app/Contents/Info.plist mac/Candil.app/Contents/MacOS -x 'android/out/*' 'build/test/*'

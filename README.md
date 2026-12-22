# Oʻzbekiston Navigator

Butun Oʻzbekiston uchun GPS navigator. iPhone Safari'da ochiladi va bosh ekranga ilova boʻlib oʻrnatiladi. Internetsiz ham ishlaydi.

Sayt: https://bakhramjumanazarov-design.github.io/surxon-navigator/

## Papkalar

- `docs/`: tayyor sayt. GitHub Pages: `main` tarmogʻi, `/docs` papkasi.
  - `docs/d/`: xarita paketlari. `baza.*` butun mamlakat uchun, `UZ-XX.*` viloyatlar uchun (`xarita` vektor xarita, `surat` sunʼiy yoʻldosh, `yol` yoʻl tarmogʻi).
  - `docs/paket.json`: paketlar roʻyxati, hajmi va versiyasi.
- `quruvchi/`: maʼlumotlarni qayta qurish skriptlari.

## Qayta qurish tartibi

Bitta papkada, `uz.wkb` (mamlakat chegarasi) va `uz.geojson` (12 km zaxira bilan) tayyor boʻlgach:

1. `ov.py`: Overture Maps qatlamlari. `pipe.py | osmium extract -s simple -p uz.geojson`: OpenStreetMap.
2. `pois.py`, `merge.py`: obyektlar va uy manzillari. `seg.py`, `roads.py`: yoʻl tarmogʻi va koʻcha nomlari.
3. `layers.py water land place bld roads poi`, `tiles.sh`: vektor xarita. Binolar alohida: `tippecanoe -Z14 -z14 -l building`.
4. `sat_find.py`, `sat_build.py`: Sentinel-2 suratlari.
5. `pack.py info tiles sat meta`: viloyat paketlari.
6. `test_nav.js`, `test_gps.js`: tekshiruvlar.

## Koʻcha nomlari

Nomlar OpenStreetMap va Overture'dan olinadi. Nomsiz koʻchaga nom faqat yonidagi kamida 3 ta uy manzili bir xil koʻchani koʻrsatganda qoʻyiladi va ilovada “nomi taxminiy” deb belgilanadi. Nomi maʼlum koʻchalarda sinalganda bu usul 89,6% hollarda toʻgʻri chiqdi.

## Manbalar

© OpenStreetMap hissadorlari (ODbL), Overture Maps Foundation 2026-12-16. Contains modified Copernicus Sentinel data 2026. Internet borida: Esri World Imagery, AWS Terrain Tiles (Mapzen), jonli tirbandlik uchun Yandex Xaritalar vidjeti. Belgilar: Maki (Mapbox, CC0).

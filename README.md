# Atractivos y Alojamientos del Perú

## Estructura
```
proj/
  data/     alojamientos.csv  atractivos.json
  scripts/  descargar_peru.py   (descarga OSM + fotos Wikimedia Commons)
  src/      main.cpp loader.h json.h models.h kdtree.h rtree.h bktree.h distance.h httplib.h
  tests/    test_all.cpp
  web/      index.html  css/estilos.css  js/main.js  js/config.js
```

## Pasos (Windows 11, MinGW/GCC)
1. Abre una terminal (CMD o PowerShell) dentro de la carpeta `proj/`.
2. Si aún no tienes `src/httplib.h`, descárgalo desde:
   https://raw.githubusercontent.com/yhirose/cpp-httplib/master/httplib.h
3. Descarga los datos reales de todo el Perú desde OpenStreetMap y Wikimedia Commons (requiere Python 3.8+ e internet):
   - Opción directa (Overpass API por departamentos, sin librerías extra):
     `python scripts/descargar_peru.py`
   - Opción rápida con PBF local de Geofabrik (`peru-latest.osm.pbf`, requiere `pip install osmium`):
     `python scripts/descargar_peru.py --pbf peru-latest.osm.pbf`
   - Si deseas saltar la consulta de fotos inicialmente:
     `python scripts/descargar_peru.py --skip-fotos`
4. Probar estructuras de datos y parsers:
   `g++ -std=c++17 -O2 tests/test_all.cpp -o t.exe` y luego `.\t.exe`
5. Compilar servidor:
   `g++ -std=c++17 -O2 -pthread src/main.cpp -o servidor.exe -lws2_32 -lwsock32`
6. Ejecutar (desde `proj/`): `.\servidor.exe .`
7. Abre http://localhost:8081 en el navegador.

Linux/Mac: igual, sin `-lws2_32 -lwsock32` y ejecutar `./servidor .`

## Planificador de rutas e IA opcional
El planificador selecciona atractivos, recomienda hoteles y calcula recorridos por carretera y tiempos usando OSRM. Como mejora futura, se podría integrar una API de IA para adaptar el orden de las visitas a las preferencias del viajero y redactar recomendaciones personalizadas. La aplicación actualmente no realiza llamadas a IA; si se implementa, la clave deberá guardarse y utilizarse en el servidor, nunca en el navegador.

## Endpoints principales
- `GET /api/stats` — conteo total indexado en memoria
- `GET /api/atractivos/area?min_lat=...&max_lat=...&min_lon=...&max_lon=...` — R-Tree de atractivos por vista
- `GET /api/alojamientos/area?min_lat=...&max_lat=...&min_lon=...&max_lon=...` — R-Tree de alojamientos por vista/zona
- `GET /api/alojamientos/cercanos?lat=...&lon=...&radio=10` — KD-Tree + Haversine
- `GET /api/buscar?q=...` — búsqueda en todo el Perú con respaldo difuso BK-Tree

Cuando una consulta de atractivos supera su límite, la muestra prioriza los registros con fotografía de Wikimedia Commons/Wikidata y completa los cupos restantes con los demás lugares, manteniendo el orden de los resultados.

## Fuentes y licencias
- Cartografía y POIs: © OpenStreetMap contributors (ODbL).
- Fotografías de atractivos: Wikimedia Commons / Wikidata (se muestra autor y licencia libre en cada ficha).
- Alojamientos sin fotografía muestran un banner genérico según tipo (hotel, hostal, casa rural).

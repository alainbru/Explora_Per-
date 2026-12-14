# 🇵🇪 Explora Perú · Atractivos, Alojamientos y Rutas

Aplicación web para explorar más de **14 000 atractivos turísticos** y **7 000 alojamientos** de todo el Perú sobre un mapa interactivo. El servidor está escrito en **C++17** y usa estructuras de datos espaciales implementadas desde cero para responder consultas geográficas rápidas, con todos los datos indexados en memoria.

## ✨ Características

- **Mapa interactivo** (MapLibre GL) con estilos Mapa, Claro, Noche y Satélite, y vista 2D o relieve 3D.
- **Atractivos por categoría**: arqueológico, natural, mirador, museo, monumento, playa, reserva y cultural, con fichas que incluyen fotografía, autor y licencia de Wikimedia Commons.
- **Alojamientos cercanos**: búsqueda por punto (radio ajustable de 1 a 50 km) o dibujando una zona en el mapa, con filtros por tipo y precio.
- **Búsqueda inteligente** en todo el país, tolerante a errores de escritura gracias al BK-Tree.
- **Planificador de rutas turísticas**: elige hasta 5 atractivos, define visitas por día y horario, y obtén una recomendación de hotel con tiempos de recorrido.
- **Ruta por calles**: origen, hasta 3 paradas y destino, con orden optimizado para reducir el tiempo por carretera (OSRM).
- **Destinos rápidos**: Cusco, Puno, Arequipa, Lima, Huaraz, Paracas, Iquitos y Trujillo.

## 🧠 Estructuras de datos y algoritmos

| Estructura | Uso |
|---|---|
| **KD-Tree** + Haversine | Alojamientos cercanos a un punto dentro de un radio |
| **R-Tree** | Consultas por área visible (atractivos y alojamientos) |
| **BK-Tree** + distancia de edición | Búsqueda difusa de lugares |

## 🛠️ Tecnologías

- **Backend:** C++17, [cpp-httplib](https://github.com/yhirose/cpp-httplib), parsers JSON/CSV propios
- **Frontend:** HTML, CSS y JavaScript con MapLibre GL
- **Datos:** OpenStreetMap, Wikidata / Wikimedia Commons, MINCETUR
- **Rutas:** OSRM
- **Pruebas:** `tests/test_all.cpp` valida las estructuras de datos y los parsers

## 📁 Estructura

```
explora-peru/
  data/     alojamientos.csv  atractivos.json  mincetur_hospedajes_sin_coordenadas.csv
  scripts/  descargar_peru.py   (descarga OSM + fotos Wikimedia Commons)
  src/      main.cpp loader.h json.h models.h kdtree.h rtree.h bktree.h distance.h httplib.h
  tests/    test_all.cpp
  web/      index.html  css/estilos.css  js/main.js  js/ruta.js  js/config.js
```

## 🚀 Instalación y ejecución (Windows 11, MinGW/GCC)

1. Abre una terminal (CMD o PowerShell) dentro de la carpeta del proyecto.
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
5. Compilar el servidor:
   `g++ -std=c++17 -O2 -pthread src/main.cpp -o servidor.exe -lws2_32 -lwsock32`
6. Ejecutar (desde la carpeta del proyecto): `.\servidor.exe .`
7. Abre http://localhost:8081 en el navegador.

**Linux/Mac:** igual, sin `-lws2_32 -lwsock32`, y ejecutar `./servidor .`

## 🐳 Docker

Construye la imagen desde la raíz del proyecto:

```sh
docker build -t explora-peru .
```

Inicia el servidor y publica el puerto 8081:

```sh
docker run --rm -p 8081:8081 explora-peru
```

Luego abre http://localhost:8081. La imagen ejecuta las pruebas durante la compilación y corre el servidor con un usuario sin privilegios.

### Desplegar en Render

1. Sube el proyecto a un repositorio Git y crea un **Web Service** en Render conectado a ese repositorio.
2. Selecciona **Docker** como entorno, con `./Dockerfile` y `.` como contexto.
3. Configura `/api/stats` como ruta de health check.
4. No definas `PORT` manualmente: Render lo proporciona y el servidor escucha en ese puerto sobre `0.0.0.0`.

## 🗺️ Planificador de rutas e IA opcional

El planificador selecciona atractivos, recomienda hoteles y calcula recorridos por carretera y tiempos usando OSRM. Como mejora futura, se podría integrar una API de IA para adaptar el orden de las visitas a las preferencias del viajero y redactar recomendaciones personalizadas. La aplicación actualmente no realiza llamadas a IA; si se implementa, la clave deberá guardarse y utilizarse en el servidor, nunca en el navegador.

## 🔌 API REST

| Endpoint | Descripción |
|---|---|
| `GET /api/stats` | Conteo total indexado en memoria |
| `GET /api/atractivos/area?min_lat=...&max_lat=...&min_lon=...&max_lon=...` | Atractivos por vista (R-Tree) |
| `GET /api/alojamientos/area?min_lat=...&max_lat=...&min_lon=...&max_lon=...` | Alojamientos por vista o zona (R-Tree) |
| `GET /api/alojamientos/cercanos?lat=...&lon=...&radio=10` | Alojamientos por radio (KD-Tree + Haversine) |
| `GET /api/buscar?q=...` | Búsqueda en todo el Perú con respaldo difuso (BK-Tree) |

Cuando una consulta de atractivos supera su límite, la muestra prioriza los registros con fotografía de Wikimedia Commons/Wikidata y completa los cupos restantes con los demás lugares, manteniendo el orden de los resultados.

## 📄 Fuentes y licencias

- Cartografía y POIs: © OpenStreetMap contributors (ODbL).
- Fotografías de atractivos: Wikimedia Commons / Wikidata (se muestra autor y licencia libre en cada ficha).
- Alojamientos sin fotografía muestran un banner genérico según tipo (hotel, hostal, casa rural).
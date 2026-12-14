#pragma once
#include <algorithm>
#include <cmath>
namespace geo {
constexpr double R = 6371008.8;
constexpr double PI = 3.14159265358979323846;
// Latitud de referencia centrada en Peru (rango aprox. 0 a -18.5 grados).
constexpr double LAT0 = -9.5;
// Limites geograficos aproximados del Peru para filtrar registros invalidos.
constexpr double PERU_MIN_LAT = -18.5;
constexpr double PERU_MAX_LAT = 0.1;
constexpr double PERU_MIN_LON = -81.5;
constexpr double PERU_MAX_LON = -68.5;

inline bool inPeru(double lat, double lon) {
  return lat >= PERU_MIN_LAT && lat <= PERU_MAX_LAT && lon >= PERU_MIN_LON && lon <= PERU_MAX_LON;
}
inline double rad(double d) { return d * PI / 180.0; }
// Haversine: distancia geodesica en metros
inline double haversine(double la1, double lo1, double la2, double lo2) {
  double dl = rad(la2 - la1), dn = rad(lo2 - lo1);
  double a = std::sin(dl / 2) * std::sin(dl / 2) +
             std::cos(rad(la1)) * std::cos(rad(la2)) * std::sin(dn / 2) * std::sin(dn / 2);
  return 2.0 * R * std::asin(std::min(1.0, std::sqrt(a)));
}
struct XY { double x, y; };
// Proyeccion equirectangular centrada en LAT0 (metros); verificada luego con Haversine.
inline XY project(double lat, double lon) { return { R * rad(lon) * std::cos(rad(LAT0)), R * rad(lat) }; }
}

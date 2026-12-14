#pragma once
#include <fstream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>
#include "distance.h"
#include "json.h"
#include "models.h"

namespace detail {

// Parsea una linea CSV respetando comillas dobles y comas internas (RFC 4180).
inline std::vector<std::string> parseCsvLine(const std::string& line) {
  std::vector<std::string> cols;
  std::string cur;
  bool inQuotes = false;
  for (size_t i = 0; i < line.size(); ++i) {
    char c = line[i];
    if (inQuotes) {
      if (c == '"') {
        if (i + 1 < line.size() && line[i + 1] == '"') {
          cur += '"';
          ++i;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else {
      if (c == '"') {
        inQuotes = true;
      } else if (c == ',') {
        cols.push_back(std::move(cur));
        cur.clear();
      } else {
        cur += c;
      }
    }
  }
  cols.push_back(std::move(cur));
  return cols;
}

inline bool tryDouble(const std::string& s, double& out) {
  if (s.empty()) return false;
  const char* p = s.c_str();
  char* end = nullptr;
  out = std::strtod(p, &end);
  return end != p && *end == '\0';
}

inline void stripBom(std::string& s) {
  if (s.size() >= 3 && (unsigned char)s[0] == 0xEF && (unsigned char)s[1] == 0xBB && (unsigned char)s[2] == 0xBF) {
    s.erase(0, 3);
  }
}

} // namespace detail

inline std::vector<Alojamiento> cargarAlojamientos(const std::string& path) {
  std::ifstream f(path, std::ios::binary);
  if (!f) throw std::runtime_error("No se pudo abrir " + path);
  std::vector<Alojamiento> v;
  std::string line;
  if (!std::getline(f, line)) return v;
  detail::stripBom(line);
  if (!line.empty() && line.back() == '\r') line.pop_back();

  auto hdr = detail::parseCsvLine(line);
  std::unordered_map<std::string, size_t> colIdx;
  for (size_t i = 0; i < hdr.size(); ++i) colIdx[hdr[i]] = i;

  auto idxOf = [&](std::initializer_list<const char*> names, size_t fallback) -> size_t {
    for (const char* name : names) {
      auto it = colIdx.find(name);
      if (it != colIdx.end()) return it->second;
    }
    return fallback;
  };
  size_t cNombre = idxOf({"nombre", "name"}, 1);
  size_t cTipo   = idxOf({"tipo", "type"}, 2);
  size_t cLat    = idxOf({"latitud", "lat"}, 3);
  size_t cLon    = idxOf({"longitud", "lon", "lng"}, 4);
  size_t cPmin   = idxOf({"precio_minimo", "pmin"}, 5);
  size_t cPmax   = idxOf({"precio_maximo", "pmax"}, 6);
  size_t cCom    = idxOf({"comunidad", "ciudad", "distrito"}, 7);
  size_t cFuente = idxOf({"fuente", "source"}, 8);

  int n = 0;
  while (std::getline(f, line)) {
    if (!line.empty() && line.back() == '\r') line.pop_back();
    if (line.empty()) continue;
    auto c = detail::parseCsvLine(line);
    auto get = [&](size_t idx) -> std::string { return idx < c.size() ? c[idx] : std::string(); };

    double lat = 0.0, lon = 0.0;
    if (!detail::tryDouble(get(cLat), lat) || !detail::tryDouble(get(cLon), lon)) continue;
    if (!geo::inPeru(lat, lon)) continue;

    std::string nombre = get(cNombre);
    if (nombre.empty()) continue;

    Alojamiento a;
    a.id = n++;
    a.nombre = std::move(nombre);
    a.tipo = get(cTipo);
    if (a.tipo.empty()) a.tipo = "hostal";
    a.lat = lat;
    a.lon = lon;
    double pmin = -1.0, pmax = -1.0;
    if (detail::tryDouble(get(cPmin), pmin)) a.pmin = pmin;
    if (detail::tryDouble(get(cPmax), pmax)) a.pmax = pmax;
    a.comunidad = get(cCom);
    a.demo = (get(cFuente).find("demostracion") != std::string::npos);
    v.push_back(std::move(a));
  }
  return v;
}

inline std::vector<Atractivo> cargarAtractivos(const std::string& path) {
  std::ifstream f(path, std::ios::binary);
  if (!f) throw std::runtime_error("No se pudo abrir " + path);
  std::stringstream ss;
  ss << f.rdbuf();
  json::Val root = json::parse(ss.str());
  if (root.type != json::Val::Array) throw std::runtime_error("atractivos.json debe ser un arreglo JSON");

  std::vector<Atractivo> v;
  v.reserve(root.arr.size());
  int nextId = 1;
  for (const auto& o : root.arr) {
    if (o.type != json::Val::Object) continue;
    double lat = o.get("lat") ? o.asNum("lat", 999.0) : o.asNum("latitud", 999.0);
    double lon = o.get("lon") ? o.asNum("lon", 999.0) : o.asNum("longitud", 999.0);
    if (!geo::inPeru(lat, lon)) continue;

    std::string nombre = o.asStr("nombre");
    if (nombre.empty()) continue;

    Atractivo a;
    a.id = (int)o.asNum("id", (double)nextId);
    if (a.id <= 0) a.id = nextId;
    ++nextId;
    a.nombre = std::move(nombre);
    a.provincia = o.asStr("provincia");
    a.departamento = o.asStr("departamento");
    a.nota = o.asStr("nota");
    a.lat = lat;
    a.lon = lon;
    a.categoria = o.asStr("categoria", "atractivo");
    a.fuente = o.asStr("fuente", "openstreetmap");
    a.imagen_url = o.asStr("imagen_url");
    a.imagen_autor = o.asStr("imagen_autor");
    a.imagen_licencia = o.asStr("imagen_licencia");
    a.imagen_fuente = o.asStr("imagen_fuente");
    v.push_back(std::move(a));
  }
  return v;
}

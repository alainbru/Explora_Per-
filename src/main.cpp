#ifdef _WIN32
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#elif _WIN32_WINNT < 0x0A00
#undef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#endif
#endif
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <unordered_map>
#include <unordered_set>
#include "httplib.h"
#include "loader.h"
#include "kdtree.h"
#include "rtree.h"
#include "bktree.h"

static std::string esc(const std::string& s) {
  std::string o;
  o.reserve(s.size() + 8);
  for (unsigned char c : s) {
    switch (c) {
      case '"':  o += "\\\""; break;
      case '\\': o += "\\\\"; break;
      case '\b': o += "\\b";  break;
      case '\f': o += "\\f";  break;
      case '\n': o += "\\n";  break;
      case '\r': o += "\\r";  break;
      case '\t': o += "\\t";  break;
      default:
        if (c < 0x20) {
          char buf[7];
          std::snprintf(buf, sizeof(buf), "\\u%04x", c);
          o += buf;
        } else {
          o += (char)c;
        }
    }
  }
  return o;
}

static std::string num(double d) {
  std::ostringstream o;
  o << std::fixed << std::setprecision(6) << d;
  return o.str();
}

static std::vector<int> sampleIndices(const std::vector<int>& ids, int limit) {
  if (limit <= 0 || (int)ids.size() <= limit) return ids;
  std::vector<int> out;
  out.reserve((size_t)limit);
  for (int i = 0; i < limit; ++i) {
    size_t idx = (size_t)i * ids.size() / (size_t)limit;
    out.push_back(ids[idx]);
  }
  return out;
}

static std::vector<int> sampleAttractionIndices(
    const std::vector<int>& ids, const std::vector<Atractivo>& items, int limit) {
  if (limit <= 0 || (int)ids.size() <= limit) return ids;

  std::vector<int> withPhotos, withoutPhotos;
  for (int idx : ids) {
    (items[idx].imagen_url.empty() ? withoutPhotos : withPhotos).push_back(idx);
  }

  std::vector<int> chosen;
  if ((int)withPhotos.size() >= limit) {
    chosen = sampleIndices(withPhotos, limit);
  } else {
    chosen = withPhotos;
    auto other = sampleIndices(withoutPhotos, limit - (int)withPhotos.size());
    chosen.insert(chosen.end(), other.begin(), other.end());
  }

  std::unordered_set<int> selected(chosen.begin(), chosen.end());
  std::vector<int> out;
  out.reserve(chosen.size());
  for (int idx : ids) {
    if (selected.count(idx)) out.push_back(idx);
  }
  return out;
}

static int getLimit(const httplib::Request& req, int defVal, int maxVal) {
  if (!req.has_param("limit")) return defVal;
  try {
    int v = std::stoi(req.get_param_value("limit"));
    if (v <= 0) return defVal;
    return std::min(v, maxVal);
  } catch (...) {
    return defVal;
  }
}

int main(int argc, char** argv) {
  std::string root = argc > 1 ? argv[1] : ".";
  int port = 8081;
  if (const char* portEnv = std::getenv("PORT")) {
    char* end = nullptr;
    const long parsedPort = std::strtol(portEnv, &end, 10);
    if (end == portEnv || *end != '\0' || parsedPort < 1 || parsedPort > 65535) {
      std::cerr << "PORT debe ser un numero entre 1 y 65535\n";
      return 1;
    }
    port = static_cast<int>(parsedPort);
  }

  std::vector<Atractivo> att;
  std::vector<Alojamiento> alo;
  try {
    att = cargarAtractivos(root + "/data/atractivos.json");
    alo = cargarAlojamientos(root + "/data/alojamientos.csv");
  } catch (std::exception& e) {
    std::cerr << e.what() << "\n";
    return 1;
  }

  KDTree kd;
  kd.build(alo);

  RTree rtAlo;
  {
    std::vector<std::pair<double, double>> ll;
    ll.reserve(alo.size());
    for (const auto& a : alo) ll.push_back({a.lat, a.lon});
    rtAlo.build(ll);
  }

  RTree rtAtt;
  {
    std::vector<std::pair<double, double>> ll;
    ll.reserve(att.size());
    for (const auto& a : att) ll.push_back({a.lat, a.lon});
    rtAtt.build(ll);
  }

  BKTree bk;
  std::vector<std::string> attNormNombre(att.size());
  std::vector<std::string> attNormLugar(att.size());
  std::unordered_map<int, size_t> attIdxById;
  attIdxById.reserve(att.size());
  for (size_t i = 0; i < att.size(); ++i) {
    bk.insert(att[i].nombre, (int)i);
    attNormNombre[i] = BKTree::norm(att[i].nombre);
    attNormLugar[i] = BKTree::norm(att[i].provincia + " " + att[i].departamento);
    attIdxById[att[i].id] = i;
  }

  std::cout << att.size() << " atractivos, " << alo.size() << " alojamientos indexados\n";

  auto aloJson = [&](int i, double d) {
    const auto& a = alo[i];
    std::string s = "{\"id\":" + std::to_string(a.id) +
                    ",\"nombre\":\"" + esc(a.nombre) +
                    "\",\"tipo\":\"" + esc(a.tipo) +
                    "\",\"lat\":" + num(a.lat) +
                    ",\"lon\":" + num(a.lon) +
                    ",\"comunidad\":\"" + esc(a.comunidad) +
                    "\",\"demo\":" + (a.demo ? "true" : "false") +
                    ",\"precio_minimo\":" + (a.pmin < 0 ? "null" : num(a.pmin)) +
                    ",\"precio_maximo\":" + (a.pmax < 0 ? "null" : num(a.pmax));
    if (d >= 0) s += ",\"distancia_km\":" + num(d);
    return s + "}";
  };

  auto attJson = [&](const Atractivo& a) {
    return "{\"id\":" + std::to_string(a.id) +
           ",\"nombre\":\"" + esc(a.nombre) +
           "\",\"lat\":" + num(a.lat) +
           ",\"lon\":" + num(a.lon) +
           ",\"provincia\":\"" + esc(a.provincia) +
           "\",\"departamento\":\"" + esc(a.departamento) +
           "\",\"categoria\":\"" + esc(a.categoria) +
           "\",\"fuente\":\"" + esc(a.fuente) +
           "\",\"nota\":\"" + esc(a.nota) +
           "\",\"imagen_url\":\"" + esc(a.imagen_url) +
           "\",\"imagen_autor\":\"" + esc(a.imagen_autor) +
           "\",\"imagen_licencia\":\"" + esc(a.imagen_licencia) +
           "\",\"imagen_fuente\":\"" + esc(a.imagen_fuente) + "\"}";
  };

  auto pass = [&](const Alojamiento& a, const httplib::Request& r) {
    std::string t = r.has_param("tipo") ? r.get_param_value("tipo") : "";
    if (!t.empty() && t != "todos" && a.tipo != t) return false;
    if (r.has_param("precio_min") || r.has_param("precio_max")) {
      if (a.pmin < 0) return false; // sin precio: se excluye al filtrar por precio
      if (r.has_param("precio_min")) {
        std::string v = r.get_param_value("precio_min");
        if (!v.empty() && a.pmin < std::stod(v)) return false;
      }
      if (r.has_param("precio_max")) {
        std::string v = r.get_param_value("precio_max");
        if (!v.empty() && a.pmin > std::stod(v)) return false;
      }
    }
    return true;
  };

  auto err = [](httplib::Response& res, int code, const std::string& m) {
    res.status = code;
    res.set_content("{\"error\":\"" + esc(m) + "\"}", "application/json");
  };

  httplib::Server svr;
  svr.set_mount_point("/", root + "/web");

  svr.Get("/api/stats", [&](const httplib::Request&, httplib::Response& res) {
    res.set_content("{\"atractivos\":" + std::to_string(att.size()) +
                    ",\"alojamientos\":" + std::to_string(alo.size()) + "}",
                    "application/json");
  });

  svr.Get("/data/atractivos.json", [&](const httplib::Request&, httplib::Response& res) {
    std::string s = "[";
    for (size_t i = 0; i < att.size(); ++i) s += (i ? "," : "") + attJson(att[i]);
    res.set_content(s + "]", "application/json");
  });

  svr.Get("/api/atractivos", [&](const httplib::Request& req, httplib::Response& res) {
    int limit = getLimit(req, 5000, 20000);
    std::vector<int> all(att.size());
    for (size_t i = 0; i < att.size(); ++i) all[i] = (int)i;
    auto picked = sampleAttractionIndices(all, att, limit);
    std::string s = "[";
    for (size_t i = 0; i < picked.size(); ++i) s += (i ? "," : "") + attJson(att[picked[i]]);
    res.set_content(s + "]", "application/json");
  });

  svr.Get("/api/atractivos/area", [&](const httplib::Request& req, httplib::Response& res) {
    try {
      for (auto k : {"min_lat", "max_lat", "min_lon", "max_lon"}) {
        if (!req.has_param(k)) { err(res, 400, std::string("falta ") + k); return; }
      }
      auto g = [&](const char* k) { return std::stod(req.get_param_value(k)); };
      double minLat = g("min_lat"), maxLat = g("max_lat"), minLon = g("min_lon"), maxLon = g("max_lon");
      std::string cat = req.has_param("categoria") ? req.get_param_value("categoria") : "";
      int limit = getLimit(req, 2500, 10000);

      std::vector<int> hits;
      for (int idx : rtAtt.search(minLat, maxLat, minLon, maxLon)) {
        if (!cat.empty() && cat != "todos" && att[idx].categoria != cat) continue;
        hits.push_back(idx);
      }
      auto picked = sampleAttractionIndices(hits, att, limit);
      std::string s;
      for (size_t i = 0; i < picked.size(); ++i) {
        if (i) s += ',';
        s += attJson(att[picked[i]]);
      }
      res.set_content("{\"total\":" + std::to_string(hits.size()) +
                      ",\"mostrados\":" + std::to_string(picked.size()) +
                      ",\"truncado\":" + (picked.size() < hits.size() ? "true" : "false") +
                      ",\"resultados\":[" + s + "]}",
                      "application/json");
    } catch (...) {
      err(res, 400, "parametros incorrectos");
    }
  });

  svr.Get("/api/atractivo", [&](const httplib::Request& req, httplib::Response& res) {
    try {
      if (!req.has_param("id")) { err(res, 400, "falta id"); return; }
      int id = std::stoi(req.get_param_value("id"));
      auto it = attIdxById.find(id);
      if (it == attIdxById.end()) { err(res, 404, "atractivo no encontrado"); return; }
      res.set_content(attJson(att[it->second]), "application/json");
    } catch (...) {
      err(res, 400, "id invalido");
    }
  });

  svr.Get("/api/buscar", [&](const httplib::Request& req, httplib::Response& res) {
    std::string q = req.has_param("q") ? req.get_param_value("q") : "";
    if (q.empty()) { err(res, 400, "falta q"); return; }

    std::string lq = BKTree::norm(q);
    if (lq.empty()) {
      res.set_content("{\"aproximado\":false,\"resultados\":[]}", "application/json");
      return;
    }

    auto splitWords = [](const std::string& str) {
      std::vector<std::string> w;
      std::string cur;
      for (char c : str) {
        if (std::isalnum((unsigned char)c)) cur += c;
        else if (!cur.empty()) { w.push_back(std::move(cur)); cur.clear(); }
      }
      if (!cur.empty()) w.push_back(std::move(cur));
      return w;
    };
    auto hasWholePhrase = [](const std::string& hay, const std::string& needle) {
      size_t pos = hay.find(needle);
      while (pos != std::string::npos) {
        bool leftOk = (pos == 0 || !std::isalnum((unsigned char)hay[pos - 1]));
        size_t end = pos + needle.size();
        bool rightOk = (end == hay.size() || !std::isalnum((unsigned char)hay[end]));
        if (leftOk && rightOk) return (int)pos;
        pos = hay.find(needle, pos + 1);
      }
      return -1;
    };

    const auto qTokens = splitWords(lq);
    constexpr size_t MAX_RES = 25;
    std::vector<std::pair<int, int>> ranked; // (score desc, index)

    for (size_t i = 0; i < att.size(); ++i) {
      const std::string& nm = attNormNombre[i];
      const std::string& lg = attNormLugar[i];
      int score = 0;

      if (nm == lq) {
        score = 1000;
      } else {
        int wp = hasWholePhrase(nm, lq);
        if (wp >= 0) {
          score = (wp == 0 ? 750 : 650);
        } else if (nm.rfind(lq, 0) == 0) {
          score = 350;
        } else if (nm.find(lq) != std::string::npos) {
          score = 250;
        } else if (qTokens.size() >= 2) {
          int inName = 0, matched = 0;
          for (const auto& tk : qTokens) {
            bool nHit = (nm.find(tk) != std::string::npos);
            bool lHit = (lg.find(tk) != std::string::npos);
            if (nHit || lHit) ++matched;
            if (nHit && tk.size() >= 3) ++inName;
          }
          if (matched == (int)qTokens.size() && inName >= 1) {
            score = 180 + 25 * inName;
          }
        }
        if (score == 0 && lg.find(lq) != std::string::npos) {
          score = 80;
        }
      }

      if (score > 0) {
        if (!att[i].imagen_url.empty()) score += 40;
        score -= std::min((int)nm.size(), 60);
        ranked.push_back({score, (int)i});
      }
    }

    std::vector<int> ids;
    bool aprox = false;
    if (!ranked.empty()) {
      std::sort(ranked.begin(), ranked.end(), [](const auto& a, const auto& b) {
        if (a.first != b.first) return a.first > b.first;
        return a.second < b.second;
      });
      for (size_t k = 0; k < ranked.size() && ids.size() < MAX_RES; ++k) {
        ids.push_back(ranked[k].second);
      }
    } else {
      aprox = true;
      int maxd = lq.size() >= 7 ? 3 : 2;
      std::unordered_set<int> seen;
      for (const auto& p : bk.search(lq, maxd)) {
        if (seen.insert(p.first).second) {
          ids.push_back(p.first);
          if (ids.size() >= MAX_RES) break;
        }
      }
    }

    std::string s = "{\"aproximado\":" + std::string(aprox ? "true" : "false") + ",\"resultados\":[";
    for (size_t k = 0; k < ids.size(); ++k) {
      if (k) s += ',';
      s += attJson(att[ids[k]]);
    }
    res.set_content(s + "]}", "application/json");
  });

  svr.Get("/api/alojamientos/cercanos", [&](const httplib::Request& req, httplib::Response& res) {
    try {
      if (!req.has_param("lat") || !req.has_param("lon")) { err(res, 400, "faltan lat/lon"); return; }
      double la = std::stod(req.get_param_value("lat"));
      double lo = std::stod(req.get_param_value("lon"));
      double km = req.has_param("radio") ? std::stod(req.get_param_value("radio")) : 10.0;
      if (km <= 0 || km > 200) { err(res, 400, "radio invalido"); return; }
      int limit = getLimit(req, 1000, 5000);

      std::vector<std::pair<int, double>> matches;
      for (const auto& p : kd.radius(la, lo, km)) {
        if (pass(alo[p.first], req)) matches.push_back(p);
      }
      size_t shown = std::min(matches.size(), (size_t)limit);
      std::string s;
      for (size_t k = 0; k < shown; ++k) {
        if (k) s += ',';
        s += aloJson(matches[k].first, matches[k].second);
      }
      res.set_content("{\"total\":" + std::to_string(matches.size()) +
                      ",\"mostrados\":" + std::to_string(shown) +
                      ",\"truncado\":" + (shown < matches.size() ? "true" : "false") +
                      ",\"radio_km\":" + num(km) +
                      ",\"resultados\":[" + s + "]}",
                      "application/json");
    } catch (...) {
      err(res, 400, "parametros incorrectos");
    }
  });

  svr.Get("/api/alojamientos/area", [&](const httplib::Request& req, httplib::Response& res) {
    try {
      for (auto k : {"min_lat", "max_lat", "min_lon", "max_lon"}) {
        if (!req.has_param(k)) { err(res, 400, std::string("falta ") + k); return; }
      }
      auto g = [&](const char* k) { return std::stod(req.get_param_value(k)); };
      int limit = getLimit(req, 2000, 10000);

      std::vector<int> hits;
      for (int i : rtAlo.search(g("min_lat"), g("max_lat"), g("min_lon"), g("max_lon"))) {
        if (pass(alo[i], req)) hits.push_back(i);
      }
      auto picked = sampleIndices(hits, limit);
      std::string s;
      for (size_t k = 0; k < picked.size(); ++k) {
        if (k) s += ',';
        s += aloJson(picked[k], -1);
      }
      res.set_content("{\"total\":" + std::to_string(hits.size()) +
                      ",\"mostrados\":" + std::to_string(picked.size()) +
                      ",\"truncado\":" + (picked.size() < hits.size() ? "true" : "false") +
                      ",\"resultados\":[" + s + "]}",
                      "application/json");
    } catch (...) {
      err(res, 400, "parametros incorrectos");
    }
  });

  std::cout << "Escuchando en 0.0.0.0:" << port << "\n";
  if (!svr.listen("0.0.0.0", port)) {
    std::cerr << "No se pudo iniciar el servidor en el puerto " << port << "\n";
    return 1;
  }
  return 0;
}

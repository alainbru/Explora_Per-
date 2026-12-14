#include <cassert>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <random>
#include "../src/kdtree.h"
#include "../src/rtree.h"
#include "../src/bktree.h"
#include "../src/loader.h"

int main() {
  assert(std::abs(geo::haversine(-15, -70, -16, -70) / 1000.0 - 111.19) < 0.1);

  // Prueba KD-Tree y R-Tree en todo el rango geografico del Peru (0 a -18.5 lat, -81.5 a -68.5 lon)
  std::mt19937 g(42);
  std::uniform_real_distribution<double> la(-18.3, -0.5), lo(-81.2, -68.8);
  std::vector<Alojamiento> v;
  std::vector<std::pair<double, double>> ll;
  for (int i = 0; i < 1500; ++i) {
    v.push_back({i, "Alojamiento " + std::to_string(i), "hotel", la(g), lo(g)});
    ll.push_back({v[i].lat, v[i].lon});
  }
  v.push_back({1500, "dup", "hotel", v[0].lat, v[0].lon});
  ll.push_back(ll[0]);

  KDTree kd;
  kd.build(v);
  RTree rt;
  rt.build(ll);

  // Verificar exactitud en norte (Piura/Loreto), centro (Lima/Cusco) y sur extremo (Tacna/Puno)
  std::vector<std::pair<double, double>> queries = {
    {-3.749, -73.253},   // Iquitos
    {-5.194, -80.632},   // Piura
    {-12.046, -77.042},  // Lima
    {-13.531, -71.967},  // Cusco
    {-18.014, -70.253},  // Tacna
  };
  for (auto [qa, qo] : queries) {
    for (double km : {10.0, 50.0, 150.0}) {
      auto r = kd.radius(qa, qo, km);
      size_t bf = 0;
      for (const auto& a : v) {
        if (geo::haversine(qa, qo, a.lat, a.lon) / 1000.0 <= km) ++bf;
      }
      assert(r.size() == bf);
    }
    auto nn = kd.nearest(qa, qo, 5);
    assert(nn.size() == 5);
    double best = 1e18;
    for (const auto& a : v) {
      best = std::min(best, geo::haversine(qa, qo, a.lat, a.lon) / 1000.0);
    }
    assert(std::abs(nn[0].second - best) < 1e-9);
  }

  auto in = rt.search(-16.0, -12.0, -78.0, -70.0);
  size_t bf = 0;
  for (const auto& p : ll) {
    if (p.first >= -16.0 && p.first <= -12.0 && p.second >= -78.0 && p.second <= -70.0) ++bf;
  }
  assert(in.size() == bf);

  // Prueba BK-Tree con tildes, eñes, errores tipograficos y nombres duplicados
  BKTree bk;
  bk.insert("Sillustani", 0);
  bk.insert("Taquile", 1);
  bk.insert("Amantaní", 2);
  bk.insert("Cañón del Colca", 3);
  bk.insert("Plaza de Armas", 4);
  bk.insert("Plaza de Armas", 5);

  auto s1 = bk.search("Silustani", 2);
  assert(!s1.empty() && s1[0].first == 0 && s1[0].second == 1);
  assert(bk.search("amantani", 0).size() == 1);
  assert(bk.search("canon del colca", 0).size() == 1);
  assert(bk.search("Plaza de Armas", 0).size() == 2);

  // Prueba parser CSV real (comillas, comas internas) y JSON real + filtro de Peru
  const std::string tmpCsv = "test_tmp_alo.csv";
  const std::string tmpJson = "test_tmp_att.json";
  {
    std::ofstream fc(tmpCsv);
    fc << "id,nombre,tipo,latitud,longitud,precio_minimo,precio_maximo,comunidad,fuente\n";
    fc << "1,\"Hotel Plaza, Cusco\",hotel,-13.5167,-71.9788,120,250,\"Cusco, Peru\",openstreetmap\n";
    fc << "2,\"Hostal \"\"Sol\"\" Norte\",hostal,-5.1945,-80.6328,,,Piura,openstreetmap\n";
    fc << "3,Fuera de Peru,hotel,-33.4489,-70.6693,,,Santiago,openstreetmap\n";
  }
  {
    std::ofstream fj(tmpJson);
    fj << "[\n"
       << "  {\"id\":1,\"nombre\":\"Machu Picchu\",\"lat\":-13.1631,\"lon\":-72.5450,\"provincia\":\"Urubamba\",\"departamento\":\"Cusco\",\"categoria\":\"arqueologico\",\"nota\":\"Ciudadela inca \\\"histórica\\\"\",\"imagen_url\":\"https://upload.wikimedia.org/example.jpg\",\"imagen_autor\":\"Autor\",\"imagen_licencia\":\"CC BY-SA 4.0\"},\n"
       << "  {\"id\":2,\"nombre\":\"Bogota\",\"lat\":4.7110,\"lon\":-74.0721,\"provincia\":\"Bogota\",\"departamento\":\"Cundinamarca\"}\n"
       << "]\n";
  }

  auto loadedAlo = cargarAlojamientos(tmpCsv);
  assert(loadedAlo.size() == 2);
  assert(loadedAlo[0].nombre == "Hotel Plaza, Cusco");
  assert(loadedAlo[0].comunidad == "Cusco, Peru");
  assert(loadedAlo[0].pmin == 120.0);
  assert(loadedAlo[1].nombre == "Hostal \"Sol\" Norte");

  auto loadedAtt = cargarAtractivos(tmpJson);
  assert(loadedAtt.size() == 1);
  assert(loadedAtt[0].nombre == "Machu Picchu");
  assert(loadedAtt[0].categoria == "arqueologico");
  assert(loadedAtt[0].imagen_url == "https://upload.wikimedia.org/example.jpg");
  assert(loadedAtt[0].imagen_licencia == "CC BY-SA 4.0");

  std::remove(tmpCsv.c_str());
  std::remove(tmpJson.c_str());

  std::cout << "OK: kdtree (Peru), rtree, bktree (UTF-8), csv/json loader\n";
  return 0;
}

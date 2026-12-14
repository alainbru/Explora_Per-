#pragma once
#include <string>
#include <vector>
// Registros usados por loader, KD-Tree, R-Tree, BK-Tree y servidor.
struct Alojamiento {
  int id = 0;
  std::string nombre;
  std::string tipo;
  double lat = 0.0;
  double lon = 0.0;
  double pmin = -1.0; // -1 = precio no disponible
  double pmax = -1.0;
  std::string comunidad;
  bool demo = false;
};

struct Atractivo {
  int id = 0;
  std::string nombre;
  std::string provincia;
  std::string departamento;
  std::string nota;
  double lat = 0.0;
  double lon = 0.0;
  std::string categoria;
  std::string fuente;
  std::string imagen_url;
  std::string imagen_autor;
  std::string imagen_licencia;
  std::string imagen_fuente;
};

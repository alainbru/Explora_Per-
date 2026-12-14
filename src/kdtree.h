#pragma once
#include <algorithm>
#include <cmath>
#include <memory>
#include <queue>
#include <vector>
#include "distance.h"
#include "models.h"
// KD-Tree 2D sobre coordenadas proyectadas (metros): build, insert, kNN y busqueda por radio.
class KDTree {
  struct Node { geo::XY p; int idx; std::unique_ptr<Node> l, r; };
  std::unique_ptr<Node> root;
  const std::vector<Alojamiento>* data = nullptr;

  static double c(const geo::XY& p, int ax) { return ax ? p.y : p.x; }

  std::unique_ptr<Node> build(std::vector<std::pair<geo::XY, int>>& v, int lo, int hi, int ax) {
    if (lo >= hi) return nullptr;
    int m = (lo + hi) / 2;
    std::nth_element(v.begin() + lo, v.begin() + m, v.begin() + hi,
                     [ax](const auto& a, const auto& b) { return c(a.first, ax) < c(b.first, ax); });
    auto n = std::make_unique<Node>();
    n->p = v[m].first;
    n->idx = v[m].second;
    n->l = build(v, lo, m, 1 - ax);
    n->r = build(v, m + 1, hi, 1 - ax);
    return n;
  }

  void ins(std::unique_ptr<Node>& n, geo::XY p, int idx, int ax) {
    if (!n) { n = std::make_unique<Node>(); n->p = p; n->idx = idx; return; }
    if (c(p, ax) < c(n->p, ax)) ins(n->l, p, idx, 1 - ax);
    else ins(n->r, p, idx, 1 - ax);
  }

  static double d2(geo::XY a, geo::XY b) { double dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }

  void rad(Node* n, geo::XY q, double r2, int ax, std::vector<int>& out) const {
    if (!n) return;
    if (d2(n->p, q) <= r2) out.push_back(n->idx);
    double diff = c(q, ax) - c(n->p, ax);
    rad((diff < 0 ? n->l : n->r).get(), q, r2, 1 - ax, out);
    if (diff * diff <= r2) rad((diff < 0 ? n->r : n->l).get(), q, r2, 1 - ax, out);
  }

  using PQ = std::priority_queue<std::pair<double, int>>;
  void knn(Node* n, geo::XY q, double qlat, double qlon, size_t k, double scale, int ax, PQ& pq) const {
    if (!n) return;
    double d = geo::haversine(qlat, qlon, (*data)[n->idx].lat, (*data)[n->idx].lon);
    if (pq.size() < k) pq.push({d, n->idx});
    else if (d < pq.top().first) { pq.pop(); pq.push({d, n->idx}); }
    double diff = c(q, ax) - c(n->p, ax);
    knn((diff < 0 ? n->l : n->r).get(), q, qlat, qlon, k, scale, 1 - ax, pq);
    if (pq.size() < k || std::abs(diff) <= pq.top().first * scale) {
      knn((diff < 0 ? n->r : n->l).get(), q, qlat, qlon, k, scale, 1 - ax, pq);
    }
  }

public:
  void build(const std::vector<Alojamiento>& d) {
    data = &d;
    std::vector<std::pair<geo::XY, int>> v;
    v.reserve(d.size());
    for (size_t i = 0; i < d.size(); ++i) v.push_back({geo::project(d[i].lat, d[i].lon), (int)i});
    root = build(v, 0, (int)v.size(), 0);
  }

  void insert(int idx) {
    ins(root, geo::project((*data)[idx].lat, (*data)[idx].lon), idx, 0);
  }

  // Margen +6% en coordenadas proyectadas para cubrir todo el Peru (0 a -18.5) y verificacion exacta con Haversine.
  std::vector<std::pair<int, double>> radius(double lat, double lon, double km) const {
    if (!root || !data || km <= 0) return {};
    std::vector<int> cand;
    double scale = std::max(1.06, std::cos(geo::rad(geo::LAT0)) / std::max(0.1, std::cos(geo::rad(lat))));
    double r = km * 1000.0 * scale;
    rad(root.get(), geo::project(lat, lon), r * r, 0, cand);
    std::vector<std::pair<int, double>> out;
    out.reserve(cand.size());
    for (int i : cand) {
      double d = geo::haversine(lat, lon, (*data)[i].lat, (*data)[i].lon) / 1000.0;
      if (d <= km) out.push_back({i, d});
    }
    std::sort(out.begin(), out.end(), [](const auto& a, const auto& b) { return a.second < b.second; });
    return out;
  }

  std::vector<std::pair<int, double>> nearest(double lat, double lon, size_t k) const {
    if (!root || !data || k == 0) return {};
    PQ pq;
    double scale = std::max(1.06, std::cos(geo::rad(geo::LAT0)) / std::max(0.1, std::cos(geo::rad(lat))));
    knn(root.get(), geo::project(lat, lon), lat, lon, k, scale, 0, pq);
    std::vector<std::pair<int, double>> out;
    out.reserve(pq.size());
    while (!pq.empty()) {
      out.push_back({pq.top().second, pq.top().first / 1000.0});
      pq.pop();
    }
    std::sort(out.begin(), out.end(), [](const auto& a, const auto& b) { return a.second < b.second; });
    return out;
  }
};

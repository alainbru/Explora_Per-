#pragma once
#include <algorithm>
#include <cctype>
#include <map>
#include <memory>
#include <string>
#include <vector>
// BK-Tree con distancia de Levenshtein y normalizacion UTF-8 (tildes/enie).
class BKTree {
  struct Node {
    std::string w;
    std::vector<int> ids;
    std::map<int, std::unique_ptr<Node>> ch;
  };
  std::unique_ptr<Node> root;

public:
  // Normaliza a minusculas y elimina tildes frecuentes del espanol (UTF-8).
  static std::string norm(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
      unsigned char c = (unsigned char)s[i];
      if (c == 0xC3 && i + 1 < s.size()) {
        unsigned char c2 = (unsigned char)s[i + 1];
        char rep = 0;
        switch (c2) {
          case 0x80: case 0x81: case 0x82: case 0x83: case 0x84:
          case 0xA0: case 0xA1: case 0xA2: case 0xA3: case 0xA4: rep = 'a'; break;
          case 0x88: case 0x89: case 0x8A: case 0x8B:
          case 0xA8: case 0xA9: case 0xAA: case 0xAB: rep = 'e'; break;
          case 0x8C: case 0x8D: case 0x8E: case 0x8F:
          case 0xAC: case 0xAD: case 0xAE: case 0xAF: rep = 'i'; break;
          case 0x92: case 0x93: case 0x94: case 0x95: case 0x96:
          case 0xB2: case 0xB3: case 0xB4: case 0xB5: case 0xB6: rep = 'o'; break;
          case 0x99: case 0x9A: case 0x9B: case 0x9C:
          case 0xB9: case 0xBA: case 0xBB: case 0xBC: rep = 'u'; break;
          case 0x91: case 0xB1: rep = 'n'; break;
          case 0x87: case 0xA7: rep = 'c'; break;
          default: break;
        }
        if (rep) { out += rep; ++i; continue; }
      }
      out += (char)std::tolower(c);
    }
    return out;
  }

  static int lev(const std::string& a, const std::string& b) {
    std::vector<int> p(b.size() + 1), c(b.size() + 1);
    for (size_t j = 0; j <= b.size(); ++j) p[j] = (int)j;
    for (size_t i = 1; i <= a.size(); ++i) {
      c[0] = (int)i;
      for (size_t j = 1; j <= b.size(); ++j) {
        c[j] = std::min({p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] != b[j - 1])});
      }
      std::swap(p, c);
    }
    return p[b.size()];
  }

  void insert(const std::string& word, int id) {
    std::string w = norm(word);
    if (w.empty()) return;
    if (!root) {
      root = std::make_unique<Node>();
      root->w = std::move(w);
      root->ids.push_back(id);
      return;
    }
    Node* n = root.get();
    for (;;) {
      int d = lev(w, n->w);
      if (d == 0) {
        n->ids.push_back(id);
        return;
      }
      auto it = n->ch.find(d);
      if (it == n->ch.end()) {
        auto m = std::make_unique<Node>();
        m->w = std::move(w);
        m->ids.push_back(id);
        n->ch[d] = std::move(m);
        return;
      }
      n = it->second.get();
    }
  }

  std::vector<std::pair<int, int>> search(const std::string& q, int maxd) const {
    std::vector<std::pair<int, int>> out;
    std::string w = norm(q);
    if (w.empty()) return out;
    std::vector<const Node*> st;
    if (root) st.push_back(root.get());
    while (!st.empty()) {
      auto n = st.back();
      st.pop_back();
      int d = lev(w, n->w);
      if (d <= maxd) {
        for (int id : n->ids) out.push_back({id, d});
      }
      for (int k = std::max(1, d - maxd); k <= d + maxd; ++k) {
        auto it = n->ch.find(k);
        if (it != n->ch.end()) st.push_back(it->second.get());
      }
    }
    std::sort(out.begin(), out.end(), [](const auto& a, const auto& b) { return a.second < b.second; });
    return out;
  }
};

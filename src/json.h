#pragma once
#include <cctype>
#include <cstdlib>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace json {

struct Val {
  enum Type { Null, Bool, Number, String, Array, Object };
  Type type = Null;
  bool b = false;
  double num = 0.0;
  std::string str;
  std::vector<Val> arr;
  std::vector<std::pair<std::string, Val>> obj;

  const Val* get(const std::string& k) const {
    if (type != Object) return nullptr;
    for (const auto& kv : obj) {
      if (kv.first == k) return &kv.second;
    }
    return nullptr;
  }
  std::string asStr(const std::string& k, const std::string& def = "") const {
    const Val* v = get(k);
    return (v && v->type == String) ? v->str : def;
  }
  double asNum(const std::string& k, double def = 0.0) const {
    const Val* v = get(k);
    return (v && v->type == Number) ? v->num : def;
  }
};

class Parser {
  const std::string& s;
  size_t i = 0;

  void ws() {
    while (i < s.size() && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) ++i;
  }
  char peek() { ws(); return i < s.size() ? s[i] : '\0'; }
  char next() {
    if (i >= s.size()) throw std::runtime_error("JSON inesperado: fin de entrada");
    return s[i++];
  }
  void expect(char c) {
    ws();
    if (next() != c) throw std::runtime_error(std::string("JSON esperaba '") + c + "'");
  }
  static void appendUtf8(std::string& out, unsigned int cp) {
    if (cp <= 0x7F) {
      out += (char)cp;
    } else if (cp <= 0x7FF) {
      out += (char)(0xC0 | ((cp >> 6) & 0x1F));
      out += (char)(0x80 | (cp & 0x3F));
    } else if (cp <= 0xFFFF) {
      out += (char)(0xE0 | ((cp >> 12) & 0x0F));
      out += (char)(0x80 | ((cp >> 6) & 0x3F));
      out += (char)(0x80 | (cp & 0x3F));
    } else {
      out += (char)(0xF0 | ((cp >> 18) & 0x07));
      out += (char)(0x80 | ((cp >> 12) & 0x3F));
      out += (char)(0x80 | ((cp >> 6) & 0x3F));
      out += (char)(0x80 | (cp & 0x3F));
    }
  }
  unsigned int hex4() {
    if (i + 4 > s.size()) throw std::runtime_error("JSON \\u incompleto");
    unsigned int v = 0;
    for (int k = 0; k < 4; ++k) {
      char c = s[i++];
      v <<= 4;
      if (c >= '0' && c <= '9') v |= (unsigned)(c - '0');
      else if (c >= 'a' && c <= 'f') v |= (unsigned)(c - 'a' + 10);
      else if (c >= 'A' && c <= 'F') v |= (unsigned)(c - 'A' + 10);
      else throw std::runtime_error("JSON hex invalido");
    }
    return v;
  }
  std::string parseStr() {
    expect('"');
    std::string out;
    while (i < s.size()) {
      char c = s[i++];
      if (c == '"') return out;
      if (c == '\\') {
        if (i >= s.size()) throw std::runtime_error("JSON escape incompleto");
        char e = s[i++];
        switch (e) {
          case '"': out += '"'; break;
          case '\\': out += '\\'; break;
          case '/': out += '/'; break;
          case 'b': out += '\b'; break;
          case 'f': out += '\f'; break;
          case 'n': out += '\n'; break;
          case 'r': out += '\r'; break;
          case 't': out += '\t'; break;
          case 'u': {
            unsigned int cp = hex4();
            if (cp >= 0xD800 && cp <= 0xDBFF && i + 2 <= s.size() && s[i] == '\\' && s[i + 1] == 'u') {
              i += 2;
              unsigned int lo = hex4();
              if (lo >= 0xDC00 && lo <= 0xDFFF) {
                cp = 0x10000 + (((cp - 0xD800) << 10) | (lo - 0xDC00));
              }
            }
            appendUtf8(out, cp);
            break;
          }
          default: out += e; break;
        }
      } else {
        out += c;
      }
    }
    throw std::runtime_error("JSON cadena sin cerrar");
  }
  Val parseNum() {
    ws();
    const char* start = s.c_str() + i;
    char* end = nullptr;
    double d = std::strtod(start, &end);
    if (end == start) throw std::runtime_error("JSON numero invalido");
    i = (size_t)(end - s.c_str());
    Val v; v.type = Val::Number; v.num = d; return v;
  }
  Val parseArr() {
    expect('[');
    Val v; v.type = Val::Array;
    if (peek() == ']') { ++i; return v; }
    for (;;) {
      v.arr.push_back(parseVal());
      char c = peek();
      if (c == ']') { ++i; return v; }
      expect(',');
    }
  }
  Val parseObj() {
    expect('{');
    Val v; v.type = Val::Object;
    if (peek() == '}') { ++i; return v; }
    for (;;) {
      std::string k = parseStr();
      expect(':');
      v.obj.emplace_back(std::move(k), parseVal());
      char c = peek();
      if (c == '}') { ++i; return v; }
      expect(',');
    }
  }
public:
  explicit Parser(const std::string& src) : s(src) {
    if (s.size() >= 3 && (unsigned char)s[0] == 0xEF && (unsigned char)s[1] == 0xBB && (unsigned char)s[2] == 0xBF) {
      i = 3; // omitir BOM UTF-8
    }
  }
  Val parseVal() {
    char c = peek();
    if (c == '{') return parseObj();
    if (c == '[') return parseArr();
    if (c == '"') { Val v; v.type = Val::String; v.str = parseStr(); return v; }
    if (c == 't' && s.compare(i, 4, "true") == 0) { i += 4; Val v; v.type = Val::Bool; v.b = true; return v; }
    if (c == 'f' && s.compare(i, 5, "false") == 0) { i += 5; Val v; v.type = Val::Bool; v.b = false; return v; }
    if (c == 'n' && s.compare(i, 4, "null") == 0) { i += 4; return Val{}; }
    if (c == '-' || std::isdigit((unsigned char)c)) return parseNum();
    throw std::runtime_error("JSON token inesperado");
  }
};

inline Val parse(const std::string& src) {
  Parser p(src);
  return p.parseVal();
}

} // namespace json

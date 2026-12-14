#pragma once
#include <vector>
#include <algorithm>
#include <cmath>
// R-Tree empaquetado con STR (Sort-Tile-Recursive). Consulta por rectangulo (x=lon, y=lat).
struct Rect { double minx,miny,maxx,maxy;
  bool inter(const Rect&o) const { return !(o.minx>maxx||o.maxx<minx||o.miny>maxy||o.maxy<miny); }
  void grow(const Rect&o){ minx=std::min(minx,o.minx);miny=std::min(miny,o.miny);maxx=std::max(maxx,o.maxx);maxy=std::max(maxy,o.maxy);} };
class RTree {
  struct Node { Rect mbr; bool leaf; std::vector<int> kids; };
  std::vector<Node> nodes; std::vector<Rect> pts; int root=-1; static constexpr size_t M=4;
  std::vector<int> pack(std::vector<int> items,bool leaf){
    size_t n=items.size(), P=(n+M-1)/M, S=(size_t)std::ceil(std::sqrt((double)P));
    auto R=[&](int i){ return leaf? pts[i]: nodes[i].mbr; };
    std::sort(items.begin(),items.end(),[&](int a,int b){return R(a).minx+R(a).maxx<R(b).minx+R(b).maxx;});
    std::vector<int> out;
    for(size_t s=0;s<n;s+=S*M){ size_t e=std::min(n,s+S*M);
      std::sort(items.begin()+s,items.begin()+e,[&](int a,int b){return R(a).miny+R(a).maxy<R(b).miny+R(b).maxy;});
      for(size_t i=s;i<e;i+=M){ Node nd; nd.leaf=leaf; nd.mbr=R(items[i]);
        for(size_t j=i;j<std::min(e,i+M);++j){ nd.kids.push_back(items[j]); nd.mbr.grow(R(items[j])); }
        nodes.push_back(nd); out.push_back((int)nodes.size()-1); } }
    return out; }
  void q(int n,const Rect&r,std::vector<int>&o) const { const Node&nd=nodes[n]; if(!nd.mbr.inter(r)) return;
    for(int k:nd.kids){ if(nd.leaf){ if(r.inter(pts[k])) o.push_back(k);} else q(k,r,o);} }
public:
  void build(const std::vector<std::pair<double,double>>& latlon){ nodes.clear(); pts.clear(); root=-1;
    std::vector<int> ids; for(size_t i=0;i<latlon.size();++i){ pts.push_back({latlon[i].second,latlon[i].first,latlon[i].second,latlon[i].first}); ids.push_back((int)i);}
    if(ids.empty()) return; auto lvl=pack(ids,true); while(lvl.size()>1) lvl=pack(lvl,false); root=lvl[0]; }
  std::vector<int> search(double minLat,double maxLat,double minLon,double maxLon) const {
    std::vector<int> o; if(root>=0) q(root,{minLon,minLat,maxLon,maxLat},o); return o; }
};

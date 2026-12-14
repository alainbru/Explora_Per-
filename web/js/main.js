const $=id=>document.getElementById(id);
const S={
  att:[],attById:new Map(),nearbyPhotos:new Map(),
  viewAlo:[],aloById:new Map(),
  sel:null,radius:10,tipo:"todos",res:[],area:null,
  mode:"explorar", // "explorar" | "cerca" | "area"
  routeSelecting:false,
  selAlo:null,tmr:null,show:{a:true,l:true},category:"todos",pickingPoint:false,toastTmr:null,searchSeq:0,
  attTotal:0,aloTotal:0,attCtrl:null,aloCtrl:null,resCtrl:null,vpTmr:null
};
const nearbyPhotoQueries=new Map();

const map=new maplibregl.Map({
  container:"map",center:CFG.center,zoom:CFG.zoom,maxPitch:75,
  style:{
    version:8,
    glyphs:"https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources:{osm:{type:"raster",...CFG.base}},
    layers:[{id:"osm",type:"raster",source:"osm"}]
  }
});
let selectedMapStyle="dark";
map.addControl(new maplibregl.NavigationControl({visualizePitch:true}),"bottom-left");

const empty={type:"FeatureCollection",features:[]};
const api=async(u,signal)=>{const r=await fetch(u,{signal});if(!r.ok)throw new Error((await r.json()).error||r.status);return r.json();};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const feat=(o,p)=>({type:"Feature",geometry:{type:"Point",coordinates:[o.lon,o.lat]},properties:p});
const popup=new maplibregl.Popup({closeButton:false,closeOnClick:false,offset:12,maxWidth:"265px"});
const pin=new maplibregl.Popup({closeButton:true,closeOnClick:false,offset:12,maxWidth:"265px"});

const CAT_LABEL={
  arqueologico:"Sitio arqueológico",
  museo:"Museo / Galería",
  mirador:"Mirador",
  monumento:"Monumento / Histórico",
  natural:"Atractivo natural",
  playa:"Playa",
  isla:"Isla",
  parque_reserva:"Parque / Reserva natural",
  cultural:"Sitio cultural / Folclore",
  atractivo:"Atractivo turístico"
};
const catLabel=c=>CAT_LABEL[c]||"Atractivo turístico";

function aloBannerHtml(tipo){
  const valid=["hotel","hostal","casa_rural","apartamento","camping"];
  const t=valid.includes(tipo)?tipo:"hostal";
  const labels={hotel:"Hotel",hostal:"Hostal",casa_rural:"Casa rural",apartamento:"Apartamento",camping:"Camping"};
  const label=labels[t];
  const svg=t==="hotel"
    ?'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-3M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/></svg>'
    :(t==="hostal"
      ?'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><path d="M2 17h20M4 17V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8M6 12h4M14 12h4"/></svg>'
      :(t==="camping"
        ?'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><path d="M3 20h18L12 4 3 20zm9-16v16"/></svg>'
        :'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5"/></svg>'));
  return `<div class="ph ph-${t}">${svg}<span>${label} · Imagen genérica</span></div>`;
}

const aloColor=["match",["get","tipo"],"hotel","#6a3fb5","hostal","#2e7d32","apartamento","#1d4ed8","camping","#4f6b46","#d9480f"];

map.on("load",async()=>{
  map.addSource("dem",{type:"raster-dem",...CFG.dem});
  map.addSource("att",{type:"geojson",data:empty,cluster:true,clusterMaxZoom:11,clusterRadius:38});
  map.addSource("att-sel",{type:"geojson",data:empty});
  map.addSource("alo",{type:"geojson",data:empty,cluster:true,clusterMaxZoom:13,clusterRadius:40});
  map.addSource("alo-res",{type:"geojson",data:empty});
  map.addSource("circ",{type:"geojson",data:empty});
  map.addSource("area",{type:"geojson",data:empty});

  map.addLayer({id:"circ-f",type:"fill",source:"circ",paint:{"fill-color":"#8a6a2f","fill-opacity":.12}});
  map.addLayer({id:"circ-l",type:"line",source:"circ",paint:{"line-color":"#8a6a2f","line-width":1.5}});
  map.addLayer({id:"area-f",type:"fill",source:"area",paint:{"fill-color":"#c77d00","fill-opacity":.12}});
  map.addLayer({id:"area-l",type:"line",source:"area",paint:{"line-color":"#c77d00","line-width":1.5}});

  // Clusters y puntos de alojamientos (modo explorar)
  map.addLayer({
    id:"alo-clusters",type:"circle",source:"alo",filter:["has","point_count"],
    paint:{
      "circle-color":["step",["get","point_count"],"#2b8a3e",25,"#795a1d",100,"#3b5bdb"],
      "circle-radius":["step",["get","point_count"],15,25,20,100,26],
      "circle-stroke-color":"#fff","circle-stroke-width":1.5
    }
  });
  map.addLayer({
    id:"alo-cluster-count",type:"symbol",source:"alo",filter:["has","point_count"],
    layout:{"text-field":["get","point_count_abbreviated"],"text-font":["Noto Sans Regular"],"text-size":12},
    paint:{"text-color":"#fff"}
  });
  map.addLayer({
    id:"alo",type:"circle",source:"alo",filter:["!",["has","point_count"]],
    paint:{
      "circle-radius":["case",["==",["get","id"],S.selAlo??-1],8.5,5.5],
      "circle-color":aloColor,"circle-stroke-color":"#fff","circle-stroke-width":1.5
    }
  });

  // Alojamientos sin agrupar (resultados de busqueda por cercania o area)
  map.addLayer({
    id:"alo-res",type:"circle",source:"alo-res",
    paint:{
      "circle-radius":["case",["==",["get","id"],S.selAlo??-1],9,6],
      "circle-color":aloColor,"circle-stroke-color":"#fff","circle-stroke-width":1.5
    }
  });

  // Halo del atractivo seleccionado
  map.addLayer({
    id:"att-halo",type:"circle",source:"att-sel",
    paint:{"circle-radius":13,"circle-color":"#e03131","circle-opacity":.28,"circle-stroke-color":"#e03131","circle-stroke-width":1.8}
  });

  // Clusters y puntos de atractivos
  map.addLayer({
    id:"att-clusters",type:"circle",source:"att",filter:["has","point_count"],
    paint:{
      "circle-color":["step",["get","point_count"],"#f08c00",20,"#e8590c",80,"#c92a2a"],
      "circle-radius":["step",["get","point_count"],16,20,21,80,27],
      "circle-stroke-color":"#fff","circle-stroke-width":1.5
    }
  });
  map.addLayer({
    id:"att-cluster-count",type:"symbol",source:"att",filter:["has","point_count"],
    layout:{"text-field":["get","point_count_abbreviated"],"text-font":["Noto Sans Regular"],"text-size":12},
    paint:{"text-color":"#fff"}
  });
  map.addLayer({
    id:"att",type:"circle",source:"att",filter:["!",["has","point_count"]],
    paint:{"circle-radius":6.5,"circle-color":"#e03131","circle-stroke-color":"#fff","circle-stroke-width":1.5}
  });

  // Prioridad unificada de clic y hover para evitar colisiones entre capas
  const hitLayers=["att","alo-res","alo","att-clusters","alo-clusters"];
  let hoverKey="";

  map.on("mousemove",e=>{
    if(window.RutaCalles&&window.RutaCalles.estaActivo()){
      map.getCanvas().style.cursor="crosshair";
      return;
    }
    if(drawing) return;
    const hits=map.queryRenderedFeatures(e.point,{layers:hitLayers.filter(l=>map.getLayer(l))});
    if(!hits.length){
      if(hoverKey){hoverKey="";map.getCanvas().style.cursor="";S.tmr=setTimeout(()=>popup.remove(),250);}
      return;
    }
    const f=hits[0],lid=f.layer.id;
    map.getCanvas().style.cursor="pointer";
    if(lid==="att"||lid==="alo-res"||lid==="alo"){
      const kind=lid==="att"?"att":"alo";
      const key=kind+":"+f.properties.id;
      clearTimeout(S.tmr);
      if(hoverKey!==key){hoverKey=key;showCard(kind,f,popup);}
    }else{
      if(hoverKey){hoverKey="";S.tmr=setTimeout(()=>popup.remove(),200);}
    }
  });

  map.on("click",async e=>{
    if(window.RutaCalles&&window.RutaCalles.estaActivo()){
      if(drawing){
        drawing=false;p0=null;map.dragPan.enable();
        $("areaBtn").classList.remove("on");$("areaBtn").setAttribute("aria-pressed","false");
        $("hint").classList.add("hidden");
        const areaSource=map.getSource("area");if(areaSource)areaSource.setData(empty);
      }
      if(S.pickingPoint){
        S.pickingPoint=false;$("pinBtn").classList.remove("on");$("pinBtn").setAttribute("aria-pressed","false");
        $("hint").classList.add("hidden");
      }
      window.RutaCalles.agregarPunto(e.lngLat);
      return;
    }
    if(drawing) return;
    if(S.pickingPoint){
      S.pickingPoint=false;
      $("pinBtn").classList.remove("on");
      $("pinBtn").setAttribute("aria-pressed","false");
      $("hint").classList.add("hidden");
      await selectPoint(e.lngLat);
      return;
    }
    const hits=map.queryRenderedFeatures(e.point,{layers:hitLayers.filter(l=>map.getLayer(l))});
    if(!hits.length) return;
    const f=hits[0],lid=f.layer.id;
    if(lid==="att"){
      if(S.routeSelecting&&window.RutaSeleccion){
        const id=+f.properties.id;
        let a=S.attById.get(id);
        if(!a){
          try{a=await api("/api/atractivo?id="+encodeURIComponent(id));}catch(_){}
        }
        if(a) window.RutaSeleccion.agregar(a);
      }else{
        await selectAtt(+f.properties.id);
      }
    }else if(lid==="alo-res"||lid==="alo"){
      pickAlo(+f.properties.id);
    }else if(lid==="att-clusters"||lid==="alo-clusters"){
      const srcName=lid==="att-clusters"?"att":"alo";
      try{
        const z=await map.getSource(srcName).getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({center:f.geometry.coordinates,zoom:Math.min(16,Math.max(z+0.5,map.getZoom()+1.5))});
      }catch(_){}
    }
  });

  try{
    const st=await api("/api/stats");
    $("cfgStats").textContent=`Índice en memoria: ${st.atractivos.toLocaleString()} atractivos · ${st.alojamientos.toLocaleString()} alojamientos`;
  }catch(_){}

  updateAttSource();
  await loadViewport();
  if(selectedMapStyle!=="osm") setMapStyle(selectedMapStyle);
  map.on("moveend",()=>{
    clearTimeout(S.vpTmr);
    S.vpTmr=setTimeout(loadViewport,220);
    applyVis();
  });
  map.on("zoom",applyVis);
});

function boundsParams(){
  const b=map.getBounds();
  return {
    min_lat:b.getSouth().toFixed(5),
    max_lat:b.getNorth().toFixed(5),
    min_lon:b.getWest().toFixed(5),
    max_lon:b.getEast().toFixed(5)
  };
}

function updateStatus(){
  const el=$("viewStatus");
  const parts=[];
  if(S.show.a) parts.push(`${S.attTotal.toLocaleString()} atractivos`);
  if(S.mode==="explorar"&&S.show.l) parts.push(`${S.aloTotal.toLocaleString()} alojamientos`);
  else if(S.mode!=="explorar"&&S.show.l) parts.push(`${S.res.length.toLocaleString()} alojamientos en resultado`);
  if(!parts.length){el.classList.add("hidden");return;}
  el.textContent="Vista actual: "+parts.join(" · ");
  el.classList.remove("hidden");
}

async function loadViewportAtt(){
  if(!S.show.a){S.attTotal=0;map.getSource("att").setData(empty);updateStatus();return;}
  if(S.attCtrl) S.attCtrl.abort();
  S.attCtrl=new AbortController();
  try{
    const p=new URLSearchParams({...boundsParams(),limit:2500});
    const d=await api("/api/atractivos/area?"+p,S.attCtrl.signal);
    S.att=d.resultados;
    S.attTotal=d.total;
    for(const a of S.att) S.attById.set(a.id,a);
    updateAttSource();
    updateStatus();
  }catch(e){if(e.name!=="AbortError")console.warn("Error cargando atractivos:",e);}
}

function updateAttSource(){
  const source=map.getSource("att");
  if(!source) return;
  const visible=S.category==="todos"?S.att:S.att.filter(a=>a.categoria===S.category);
  source.setData({type:"FeatureCollection",features:visible.map(a=>feat(a,{id:a.id,categoria:a.categoria||"atractivo"}))});
}

async function loadViewportAlo(){
  if(S.mode!=="explorar") return;
  if(!S.show.l){S.aloTotal=0;map.getSource("alo").setData(empty);updateStatus();return;}
  if(S.aloCtrl) S.aloCtrl.abort();
  S.aloCtrl=new AbortController();
  try{
    const p=qs({...boundsParams(),limit:2000});
    const d=await api("/api/alojamientos/area?"+p,S.aloCtrl.signal);
    if(S.mode!=="explorar") return;
    S.viewAlo=d.resultados;
    S.aloTotal=d.total;
    for(const a of S.viewAlo) S.aloById.set(a.id,a);
    map.getSource("alo-res").setData(empty);
    map.getSource("alo").setData({type:"FeatureCollection",features:S.viewAlo.map(a=>feat(a,{id:a.id,tipo:a.tipo}))});
    updateStatus();
  }catch(e){if(e.name!=="AbortError")console.warn("Error cargando alojamientos:",e);}
}

async function loadViewport(){
  await Promise.all([loadViewportAtt(),loadViewportAlo()]);
  applyVis();
}

function cardHtml(L,id){
  if(L==="att"){
    const a=S.attById.get(id);
    if(!a) return "";
    const reference=S.nearbyPhotos.get(id);
    const photoUrl=a.imagen_url||reference&&reference.imagen_url;
    const photo=photoUrl
      ?`<div class="ph ph-img"><img src="${esc(photoUrl)}" alt="${esc(a.nombre)}" loading="lazy" onerror="this.parentElement.classList.remove('ph-img');this.parentElement.textContent='Fotografía no disponible'"></div>`
      :`<div class="ph">${esc(catLabel(a.categoria))}</div>`;
    const lugar=[a.provincia,a.departamento].filter(Boolean).join(", ");
    const credit=photoUrl
      ?`<small class="attr">${reference&&!a.imagen_url?`Imagen referencial: ${esc(reference.nombre)} (${reference.distancia.toFixed(1)} km) · `:""}📷 ${esc(a.imagen_autor||reference&&reference.imagen_autor||"Wikimedia Commons")} · ${esc(a.imagen_licencia||reference&&reference.imagen_licencia||"Licencia libre")}${a.imagen_fuente?" ("+esc(a.imagen_fuente)+")":reference&&!a.imagen_url&&reference.imagen_fuente?" ("+esc(reference.imagen_fuente)+")":""}</small>`
      :"";
    return `<div class="card" data-att-id="${a.id}">${photo}<div class="bd"><h4>${esc(a.nombre)}</h4>
      ${lugar?`<small>${esc(lugar)}</small>`:""}
      <small>${esc(catLabel(a.categoria))} · ${a.lat.toFixed(4)}, ${a.lon.toFixed(4)}</small>
      ${a.nota?`<small>${esc(a.nota)}</small>`:""}
      ${a.fuente?`<small class="attr">Fuente: ${esc(a.fuente)}</small>`:""}
      ${credit}</div></div>`;
  }
  const a=S.res.find(x=>x.id===id)||S.aloById.get(id);
  if(!a) return "";
  const p=a.precio_minimo==null?"Precio no disponible":`S/ ${a.precio_minimo}${a.precio_maximo?`–${a.precio_maximo}`:""}`;
  return `<div class="card">${aloBannerHtml(a.tipo)}<div class="bd"><h4>${esc(a.nombre)}</h4>
    <small>${a.tipo.replace("_"," ")}${a.comunidad?" · "+esc(a.comunidad):""}</small>
    ${a.distancia_km!=null?`<small>${a.distancia_km.toFixed(2)} km del atractivo</small>`:""}
    <small>${p}</small>${a.demo?`<small>⚠ Registro de demostración (ficticio)</small>`:""}</div></div>`;
}

async function findNearbyPhoto(a){
  const cell=.2,latCell=Math.floor(a.lat/cell),lonCell=Math.floor(a.lon/cell);
  const key=`${latCell}:${lonCell}`;
  if(!nearbyPhotoQueries.has(key)){
    const p=new URLSearchParams({
      min_lat:String(latCell*cell-.15),max_lat:String((latCell+1)*cell+.15),
      min_lon:String(lonCell*cell-.15),max_lon:String((lonCell+1)*cell+.15),limit:"10000"
    });
    const request=api("/api/atractivos/area?"+p)
      .then(data=>data.resultados.filter(item=>item.imagen_url))
      .catch(error=>{nearbyPhotoQueries.delete(key);throw error;});
    nearbyPhotoQueries.set(key,request);
  }
  const candidates=await nearbyPhotoQueries.get(key);
  const nearby=candidates.map(item=>({...item,distancia:turf.distance([a.lon,a.lat],[item.lon,item.lat])}))
    .filter(item=>item.id!==a.id&&item.distancia<=5);
  const sameProvince=nearby.filter(item=>item.provincia===a.provincia);
  return (sameProvince.length?sameProvince:nearby.filter(item=>item.departamento===a.departamento))
    .sort((left,right)=>left.distancia-right.distancia)[0]||null;
}

function loadNearbyPhoto(id,pop){
  const a=S.attById.get(id);
  if(!a||a.imagen_url||S.nearbyPhotos.has(id))return;
  findNearbyPhoto(a).then(reference=>{
    S.nearbyPhotos.set(id,reference);
    if(!reference)return;
    const element=pop.getElement();
    if(pop.isOpen()&&element&&element.querySelector(`[data-att-id="${id}"]`)){
      pop.setHTML(cardHtml("att",id));
    }
  }).catch(error=>console.warn("No se pudo cargar una imagen referencial cercana:",error));
}

function showCard(L,f,pop){
  const id=+f.properties.id;
  const html=cardHtml(L,id);
  if(!html) return;
  const c=f.geometry.coordinates.slice();
  pop.setLngLat(c).setHTML(html).addTo(map);
  if(L==="att")loadNearbyPhoto(id,pop);
  const el=pop.getElement();
  el.onmouseenter=()=>clearTimeout(S.tmr);
  el.onmouseleave=()=>{S.tmr=setTimeout(()=>pop.remove(),250);};
}

async function selectAtt(id){
  let a=S.attById.get(id);
  if(!a){
    try{
      a=await api("/api/atractivo?id="+encodeURIComponent(id));
      if(a&&a.id) S.attById.set(a.id,a);
    }catch(_){}
  }
  if(!a) return;
  const wasExploring=S.mode==="explorar";
  if(S.aloCtrl) S.aloCtrl.abort();
  S.sel=a;S.mode="cerca";S.area=null;S.selAlo=null;
  S.pickingPoint=false;
  $("pinBtn").classList.remove("on");
  $("pinBtn").setAttribute("aria-pressed","false");
  map.getSource("area").setData(empty);
  map.getSource("att-sel").setData({type:"FeatureCollection",features:[feat(a,{id:a.id})]});
  popup.remove();pin.remove();
  pin.setLngLat([a.lon,a.lat]).setHTML(cardHtml("att",a.id)).addTo(map);
  loadNearbyPhoto(a.id,pin);
  map.easeTo({center:[a.lon,a.lat],zoom:Math.max(map.getZoom(),12)});
  if(wasExploring) S.radius=+$("cfgR").value;
  syncRadiusUI();
  await refresh();
}

async function selectPoint(point){
  const wasExploring=S.mode==="explorar";
  if(S.aloCtrl) S.aloCtrl.abort();
  S.sel={nombre:"Punto seleccionado",lat:point.lat,lon:point.lng};
  S.mode="cerca";S.area=null;S.selAlo=null;
  map.getSource("area").setData(empty);
  map.getSource("att-sel").setData(empty);
  popup.remove();pin.remove();
  pin.setLngLat([point.lng,point.lat])
    .setHTML(`<div class="card"><div class="bd"><h4>Punto seleccionado</h4><small>${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}</small><small>Buscando alojamientos cercanos…</small></div></div>`)
    .addTo(map);
  if(wasExploring) S.radius=+$("cfgR").value;
  syncRadiusUI();
  await refresh();
}

function circle(){
  map.getSource("circ").setData(S.mode==="cerca"&&S.sel?turf.circle([S.sel.lon,S.sel.lat],S.radius,{units:"kilometers",steps:128}):empty);
}

function qs(o){
  const p=new URLSearchParams(o);
  if(S.tipo!=="todos") p.set("tipo",S.tipo);
  return p;
}

async function refresh(){
  if(S.resCtrl) S.resCtrl.abort();
  S.resCtrl=new AbortController();
  $("panel").classList.remove("hidden");
  $("modeBadge").textContent=S.mode==="cerca"?"Búsqueda por radio":"Búsqueda por zona";
  $("panelHeading").textContent=S.mode==="cerca"?"Alojamientos cercanos":"Alojamientos en la zona";
  $("radiusWrap").classList.toggle("hidden",S.mode!=="cerca");
  $("psum").textContent="Cargando resultados...";
  $("list").innerHTML="";
  circle();
  try{
    let d;
    if(S.mode==="cerca"){
      if(!S.sel) return;
      $("ptitle").textContent="Cerca de "+S.sel.nombre;
      d=await api("/api/alojamientos/cercanos?"+qs({lat:S.sel.lat,lon:S.sel.lon,radio:S.radius,limit:500}),S.resCtrl.signal);
      $("psum").textContent=`Se encontraron ${d.total.toLocaleString()} alojamientos dentro de un radio de ${S.radius} km`+(d.truncado?` (mostrando ${d.mostrados})`:"");
    }else{
      $("ptitle").textContent="Alojamientos en la zona seleccionada";
      d=await api("/api/alojamientos/area?"+qs({...S.area,limit:1000}),S.resCtrl.signal);
      $("psum").textContent=`Se encontraron ${d.total.toLocaleString()} alojamientos en la zona`+(d.truncado?` (mostrando ${d.mostrados})`:"");
    }
    S.res=d.resultados;
    for(const a of S.res) S.aloById.set(a.id,a);
    renderList();drawAlo();
  }catch(e){
    if(e.name!=="AbortError") $("psum").textContent="Error al consultar los datos: "+e.message;
  }
}

function renderList(){
  const L=$("list");
  const query=$("fQuery").value.trim().toLocaleLowerCase("es");
  const sort=$("fSort").value;
  const results=S.res.filter(a=>!query||[a.nombre,a.comunidad,a.tipo].some(v=>String(v||"").toLocaleLowerCase("es").includes(query)));
  results.sort((a,b)=>{
    if(sort==="name") return a.nombre.localeCompare(b.nombre,"es");
    return (a.distancia_km??Infinity)-(b.distancia_km??Infinity);
  });
  if(!results.length){
    L.innerHTML=`<p class="mut">${S.res.length?"No hay resultados que coincidan con ese filtro.":`No se encontraron alojamientos${S.mode==="cerca"?" dentro de este radio. Prueba ampliando la distancia":" en esta zona."}`}</p>`;
    return;
  }
  L.innerHTML=results.map(a=>`<div class="item ${a.id===S.selAlo?"sel":""}" data-id="${a.id}" tabindex="0" role="button" aria-label="Ver ${esc(a.nombre)}"><span class="tag" data-type="${esc(a.tipo)}">${esc(a.tipo.replace("_"," "))}</span>${a.demo?'<span class="tag demo">DEMO</span>':""}<b>${esc(a.nombre)}</b>
    <div class="mut">${a.distancia_km!=null?a.distancia_km.toFixed(2)+" km · ":""}${a.precio_minimo==null?"Precio no disponible":"S/ "+a.precio_minimo}${a.comunidad?" · "+esc(a.comunidad):""}</div></div>`).join("");
  L.querySelectorAll(".item").forEach(e=>{
    e.onclick=()=>pickAlo(+e.dataset.id);
    e.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();pickAlo(+e.dataset.id);}};
  });
}

function drawAlo(){
  map.getSource("alo").setData(empty);
  map.getSource("alo-res").setData({type:"FeatureCollection",features:S.res.map(a=>feat(a,{id:a.id,tipo:a.tipo}))});
  applyVis();
}

function pickAlo(id){
  S.selAlo=id;
  const a=S.res.find(x=>x.id===id)||S.aloById.get(id);
  if(!a) return;
  if(map.getLayer("alo-res")) map.setPaintProperty("alo-res","circle-radius",["case",["==",["get","id"],id],9.5,6]);
  if(map.getLayer("alo")) map.setPaintProperty("alo","circle-radius",["case",["==",["get","id"],id],9.5,5.5]);
  map.easeTo({center:[a.lon,a.lat],zoom:Math.max(map.getZoom(),14)});
  popup.remove();
  new maplibregl.Popup({offset:12,closeOnClick:true,maxWidth:"265px"}).setLngLat([a.lon,a.lat]).setHTML(cardHtml("alo",id)).addTo(map);
  if(S.mode!=="explorar") renderList();
}

function clearSel(){
  if(S.resCtrl) S.resCtrl.abort();
  S.pickingPoint=false;
  $("pinBtn").classList.remove("on");
  $("pinBtn").setAttribute("aria-pressed","false");
  $("areaBtn").classList.remove("on");
  $("areaBtn").setAttribute("aria-pressed","false");
  $("hint").classList.add("hidden");
  drawing=false;
  map.dragPan.enable();
  S.sel=null;S.area=null;S.res=[];S.selAlo=null;S.mode="explorar";
  pin.remove();$("panel").classList.add("hidden");
  ["att-sel","alo-res","circ","area"].forEach(s=>{const source=map.getSource(s);if(source)source.setData(empty);});
  loadViewportAlo();
}

$("px").onclick=clearSel;
$("fT").onchange=()=>{
  S.tipo=$("fT").value;
  document.querySelector(".filter-type").dataset.type=S.tipo;
  if(S.mode==="explorar") loadViewportAlo();
  else refresh();
};
$("fRRange").oninput=()=>{S.radius=+$("fRRange").value;syncRadiusUI();};
$("fRRange").onchange=()=>{if(S.sel&&S.mode==="cerca")refresh();};
$("cfgR").onchange=()=>{S.radius=+$("cfgR").value;syncRadiusUI();if(S.sel&&S.mode==="cerca")refresh();};
$("fQuery").oninput=renderList;
$("fSort").onchange=renderList;
document.querySelectorAll(".radius-presets [data-r]").forEach(button=>button.onclick=()=>{
  S.radius=+button.dataset.r;
  syncRadiusUI();
  if(S.sel&&S.mode==="cerca")refresh();
});

function syncRadiusUI(){
  $("fRRange").value=S.radius;
  $("rVal").textContent=`${S.radius} km`;
  $("cfgR").value=String(S.radius);
  document.querySelectorAll(".radius-presets [data-r]").forEach(button=>{
    const active=+button.dataset.r===S.radius;
    button.classList.toggle("on",active);
    button.setAttribute("aria-pressed",String(active));
  });
}

// Buscador global en todo el Peru (ranking + BK-Tree difuso)
let st;
async function runSearch(q){
  const searchId=++S.searchSeq;
  $("searchSpin").classList.remove("hidden");
  let d;
  try{
    d=await api("/api/buscar?q="+encodeURIComponent(q));
  }finally{
    if(searchId===S.searchSeq) $("searchSpin").classList.add("hidden");
  }
  if(searchId!==S.searchSeq||$("q").value.trim()!==q) return d;
  for(const a of d.resultados) S.attById.set(a.id,a);
  $("sug").innerHTML=
    (d.aproximado&&d.resultados.length?'<div class="mut" style="cursor:default">¿Quisiste decir...?</div>':"")+
    (d.resultados.map(a=>{
      const loc=[a.provincia,a.departamento].filter(Boolean).join(", ");
      return `<div data-id="${a.id}" data-name="${esc(a.nombre)}">${esc(a.nombre)}${loc?`<small>${esc(loc)}</small>`:""}</div>`;
    }).join("")||'<div class="mut">Sin resultados</div>');
  $("sug").querySelectorAll("[data-id]").forEach(e=>e.onclick=()=>{
    $("sug").innerHTML="";
    $("q").value=e.dataset.name||e.textContent;
    selectAtt(+e.dataset.id);
  });
  return d;
}

$("q").oninput=()=>{
  clearTimeout(st);
  const q=$("q").value.trim();
  $("qClear").classList.toggle("hidden",!q);
  S.searchSeq++;
  $("searchSpin").classList.add("hidden");
  if(!q){$("sug").innerHTML="";return;}
  st=setTimeout(()=>{runSearch(q).catch(e=>showToast("No se pudo completar la búsqueda: "+e.message));},200);
};

$("q").addEventListener("keydown",async e=>{
  if(e.key!=="Enter") return;
  e.preventDefault();
  clearTimeout(st);
  const q=$("q").value.trim();
  if(!q) return;
  let first=$("sug").querySelector("[data-id]");
  if(!first){
    try{
      await runSearch(q);
      first=$("sug").querySelector("[data-id]");
    }catch(e){showToast("No se pudo completar la búsqueda: "+e.message);}
  }
  if(first){
    $("sug").innerHTML="";
    $("q").value=first.dataset.name||first.textContent;
    selectAtt(+first.dataset.id);
  }
});

document.addEventListener("click",e=>{
  if(!e.target.closest(".search")) $("sug").innerHTML="";
});

function showToast(message){
  const toast=$("toast");
  toast.textContent=message;
  toast.classList.remove("hidden");
  clearTimeout(S.toastTmr);
  S.toastTmr=setTimeout(()=>toast.classList.add("hidden"),4200);
}

$("qClear").onclick=()=>{
  $("q").value="";
  $("sug").innerHTML="";
  $("qClear").classList.add("hidden");
  $("searchSpin").classList.add("hidden");
  S.searchSeq++;
  $("q").focus();
};

document.querySelectorAll("#catChips [data-cat]").forEach(button=>button.onclick=()=>{
  S.category=button.dataset.cat;
  document.querySelectorAll("#catChips [data-cat]").forEach(chip=>{
    const active=chip===button;
    chip.classList.toggle("on",active);
    chip.setAttribute("aria-pressed",String(active));
  });
  updateAttSource();
});

CFG.quickDestinations.forEach(destination=>{
  const button=document.createElement("button");
  button.className="chip";
  button.type="button";
  button.textContent=destination.name;
  button.title=`Explorar ${destination.name}`;
  button.onclick=()=>map.flyTo({center:[destination.lon,destination.lat],zoom:destination.zoom,duration:900});
  $("destChips").appendChild(button);
});

function setMapStyle(styleName){
  const style=CFG.styles[styleName];
  if(!style) return;
  selectedMapStyle=styleName;
  if(!map.getLayer("circ-f")) return;
  if(map.getLayer("osm")) map.removeLayer("osm");
  if(map.getSource("osm")) map.removeSource("osm");
  const {label,...sourceOptions}=style;
  map.addSource("osm",{type:"raster",...sourceOptions});
  const paint=styleName==="dark"?{"raster-brightness-min":1,"raster-brightness-max":0,"raster-hue-rotate":180,"raster-saturation":-0.3}
    :styleName==="voyager"?{"raster-saturation":-0.6,"raster-brightness-min":0.18}:{};
  const first=map.getLayer("edificios")?"edificios":"circ-f";
  map.addLayer({id:"osm",type:"raster",source:"osm",paint},first);
  const night=styleName==="dark";
  document.body.classList.toggle("theme-dark",night);
  $("themeBtn").textContent=night?"☀":"☾";
  $("themeBtn").title=night?"Cambiar a tema claro":"Cambiar a tema oscuro";
  $("themeBtn").setAttribute("aria-label",$("themeBtn").title);
  document.querySelectorAll("#styleSeg [data-style]").forEach(button=>{
    const active=button.dataset.style===styleName;
    button.classList.toggle("on",active);
    button.setAttribute("aria-pressed",String(active));
  });
}

document.querySelectorAll("#styleSeg [data-style]").forEach(button=>button.onclick=()=>setMapStyle(button.dataset.style));
$("themeBtn").onclick=()=>{
  const dark=document.body.classList.toggle("theme-dark");
  $("themeBtn").textContent=dark?"☀":"☾";
  $("themeBtn").title=dark?"Cambiar a tema claro":"Cambiar a tema oscuro";
  $("themeBtn").setAttribute("aria-label",$("themeBtn").title);
};

$("resetViewBtn").onclick=()=>{
  clearSel();
  S.category="todos";
  document.querySelectorAll("#catChips [data-cat]").forEach(button=>{
    const active=button.dataset.cat==="todos";
    button.classList.toggle("on",active);
    button.setAttribute("aria-pressed",String(active));
  });
  updateAttSource();
  map.flyTo({center:CFG.center,zoom:CFG.zoom,pitch:0,bearing:0,duration:900});
};

$("pinBtn").onclick=()=>{
  S.pickingPoint=!S.pickingPoint;
  if(S.pickingPoint&&drawing){
    drawing=false;
    map.dragPan.enable();
    $("areaBtn").classList.remove("on");
    $("areaBtn").setAttribute("aria-pressed","false");
    $("hint").classList.add("hidden");
  }
  $("pinBtn").classList.toggle("on",S.pickingPoint);
  $("pinBtn").setAttribute("aria-pressed",String(S.pickingPoint));
  $("hint").textContent="Haz clic en el mapa para buscar alojamientos cercanos · Esc para cancelar";
  $("hint").classList.toggle("hidden",!S.pickingPoint);
};

$("locBtn").onclick=()=>{
  if(!navigator.geolocation){showToast("Este navegador no permite consultar la ubicación.");return;}
  $("locBtn").classList.add("on");
  navigator.geolocation.getCurrentPosition(position=>{
    $("locBtn").classList.remove("on");
    const point={lng:position.coords.longitude,lat:position.coords.latitude};
    map.flyTo({center:[point.lng,point.lat],zoom:13,duration:900});
    selectPoint(point).catch(e=>showToast("No se pudieron cargar alojamientos cercanos: "+e.message));
  },error=>{
    $("locBtn").classList.remove("on");
    const messages={1:"Permite el acceso a tu ubicación para usar esta función.",2:"No se pudo determinar tu ubicación.",3:"La solicitud de ubicación tardó demasiado."};
    showToast(messages[error.code]||"No se pudo obtener tu ubicación.");
  },{enableHighAccuracy:true,timeout:10000});
};

// Configuracion de visibilidad
function applyVis(){
  const zoom=map.getZoom();
  const attVisible=zoom>=5.5&&S.show.a;
  const aloVisible=zoom>=9&&S.show.l;
  ["att-clusters","att-cluster-count"].forEach(l=>{
    if(map.getLayer(l))map.setLayoutProperty(l,"visibility",attVisible?"visible":"none");
  });
  ["att"].forEach(l=>{
    if(map.getLayer(l))map.setLayoutProperty(l,"visibility",zoom>=7&&S.show.a?"visible":"none");
  });
  ["att-halo"].forEach(l=>{
    if(map.getLayer(l))map.setLayoutProperty(l,"visibility",zoom>=7&&S.show.a?"visible":"none");
  });
  ["alo-clusters","alo-cluster-count"].forEach(l=>{
    if(map.getLayer(l))map.setLayoutProperty(l,"visibility",zoom>=9&&S.show.l?"visible":"none");
  });
  ["alo","alo-res"].forEach(l=>{
    if(map.getLayer(l))map.setLayoutProperty(l,"visibility",zoom>=11&&S.show.l?"visible":"none");
  });
  updateStatus();
}
$("gear").onclick=()=>{
  const open=$("cfg").classList.toggle("hidden")===false;
  $("gear").setAttribute("aria-expanded",String(open));
};
$("cfgClose").onclick=()=>{$("cfg").classList.add("hidden");$("gear").setAttribute("aria-expanded","false");};
$("cfgA").onchange=e=>{S.show.a=e.target.checked;loadViewportAtt();applyVis();};
$("cfgL").onchange=e=>{S.show.l=e.target.checked;if(S.mode==="explorar")loadViewportAlo();applyVis();};
$("cfgLeg").onchange=e=>$("legend").classList.toggle("hidden",!e.target.checked);
$("legToggle").onclick=()=>{
  const collapsed=$("legBody").classList.toggle("hidden");
  $("legToggle").textContent=collapsed?"▸":"▾";
  $("legToggle").setAttribute("aria-expanded",String(!collapsed));
};

document.addEventListener("keydown",event=>{
  if(event.key==="Escape"){
    if(window.RutaCalles&&window.RutaCalles.estaActivo())window.RutaCalles.cancelarSeleccion();
    if(S.routeSelecting&&window.RutaSeleccion)window.RutaSeleccion.cancelar();
    if(S.pickingPoint){S.pickingPoint=false;$("pinBtn").classList.remove("on");$("pinBtn").setAttribute("aria-pressed","false");$("hint").classList.add("hidden");}
    $("cfg").classList.add("hidden");
    $("gear").setAttribute("aria-expanded","false");
    $("sug").innerHTML="";
  }else if(event.key==="/"&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
    event.preventDefault();
    $("q").focus();
  }
});

// 2D / 3D en el mismo mapa
function set3D(on){
  $("b3d").classList.toggle("on",on);$("b2d").classList.toggle("on",!on);
  if(on){
    try{map.setTerrain({source:"dem",exaggeration:CFG.exaggeration});}catch(e){console.warn("DEM no disponible",e);}
    if(!map.getSource("ofm")) map.addSource("ofm",{type:"vector",url:"https://tiles.openfreemap.org/planet"});
    if(!map.getLayer("edificios")) map.addLayer({id:"edificios",type:"fill-extrusion",source:"ofm","source-layer":"building",minzoom:14,
      paint:{"fill-extrusion-color":"#c9b8a6","fill-extrusion-height":["coalesce",["get","render_height"],6],
      "fill-extrusion-base":["coalesce",["get","render_min_height"],0],"fill-extrusion-opacity":0.9}},map.getLayer("circ-f")?"circ-f":undefined);
    map.easeTo({pitch:60,zoom:map.getZoom()>=11?Math.max(map.getZoom(),15.5):map.getZoom(),duration:800});
  }else{
    if(map.getLayer("edificios")) map.removeLayer("edificios");
    map.easeTo({pitch:0,bearing:0,duration:800});
    map.once("moveend",()=>map.setTerrain(null));
  }
}
$("b3d").onclick=()=>set3D(true);
$("b2d").onclick=()=>set3D(false);

// Seleccion de zona (rectangulo) con R-Tree
let drawing=false,p0=null;
$("areaBtn").onclick=()=>{
  drawing=!drawing;
  if(drawing&&S.pickingPoint){
    S.pickingPoint=false;
    $("pinBtn").classList.remove("on");
    $("pinBtn").setAttribute("aria-pressed","false");
  }
  $("areaBtn").classList.toggle("on",drawing);
  $("areaBtn").setAttribute("aria-pressed",String(drawing));
  $("hint").textContent="Arrastra sobre el mapa para marcar una zona";
  $("hint").classList.toggle("hidden",!drawing);
  drawing?map.dragPan.disable():map.dragPan.enable();
  if(!drawing) map.getSource("area").setData(empty);
};
const rect=(a,b)=>turf.bboxPolygon([Math.min(a.lng,b.lng),Math.min(a.lat,b.lat),Math.max(a.lng,b.lng),Math.max(a.lat,b.lat)]);
map.on("mousedown",e=>{if(drawing)p0=e.lngLat;});
map.on("mousemove",e=>{if(drawing&&p0)map.getSource("area").setData(rect(p0,e.lngLat));});
map.on("mouseup",async e=>{
  if(!drawing||!p0) return;
  const a=p0,b=e.lngLat;p0=null;drawing=false;map.dragPan.enable();
  $("areaBtn").classList.remove("on");
  $("areaBtn").setAttribute("aria-pressed","false");
  $("hint").classList.add("hidden");
  if(Math.abs(a.lng-b.lng)<1e-4) return;
  if(S.aloCtrl) S.aloCtrl.abort();
  pin.remove();map.getSource("att-sel").setData(empty);
  S.sel=null;S.mode="area";S.selAlo=null;
  S.area={
    min_lat:Math.min(a.lat,b.lat),max_lat:Math.max(a.lat,b.lat),
    min_lon:Math.min(a.lng,b.lng),max_lon:Math.max(a.lng,b.lng)
  };
  await refresh();
  map.getSource("area").setData(rect(a,b));
});

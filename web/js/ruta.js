// Planificador turístico y trazado de recorridos por calles (OSRM).
(()=>{
const MAX=5, COL=["#e8590c","#1971c2","#2f9e44","#9c36b5","#c92a2a"];
let lugares=[], hoteles=[], todos=null, marcas=[], capas=[], turno=0;
let modoMapa=false;
let origenCalle=null,destinoCalle=null,paradasCalle=[],rolSeleccionCalle=null;
let marcadoresCalle=[],solicitudCalle=0;
const acciones=document.createElement("div");
acciones.id="routeActions";
acciones.className="route-actions";
const btn=document.createElement("button");
btn.id="rutaBtn";btn.type="button";btn.className="box";btn.setAttribute("aria-label","Planear mi ruta");
btn.innerHTML='<span class="route-drop" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17l3-3 2 2 5-6"/><circle cx="7" cy="17" r="1"/><circle cx="17" cy="10" r="1"/></svg></span><span>Planear mi ruta</span>';
const streetBtn=document.createElement("button");
streetBtn.id="rutaCallesBtn";streetBtn.type="button";streetBtn.className="box";streetBtn.setAttribute("aria-label","Trazar recorrido por calles");streetBtn.setAttribute("aria-expanded","false");
streetBtn.innerHTML='<span class="route-street-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3 3 21M19 3l2 18M12 5v3m0 4v3m0 4v1"/></svg></span><span>Ruta por calles</span>';
const p=document.createElement("aside");
p.id="ruta";p.className="box hidden";
p.innerHTML=`<div class="r-head"><b>Mi ruta turística</b><button type="button" id="rX">×</button></div>
<input id="rQ" placeholder="Escribe un lugar turístico (máx. 5)" autocomplete="off"><div id="rSug"></div>
<button type="button" id="rSel">Agregar el lugar marcado en el mapa</button>
<button type="button" id="rMapSel" aria-pressed="false">Seleccionar lugares directamente en el mapa</button>
<div id="rMapStatus" class="r-map-status hidden">Modo selección activo: haz clic en los puntos rojos del mapa</div>
<div id="rList"></div>
<label>Visitas por día <input id="rPorDia" type="number" value="2" min="1" max="5"></label>
<label>Salgo a las <input id="rIni" type="time" value="08:00"></label>
<label>Horas disponibles por día <input id="rMax" type="number" value="10" min="1" max="24"></label>
<button type="button" id="rCalc" class="r-main">Recomendar hotel y calcular</button>
<details class="r-ai">
<summary>Mejora futura: recomendaciones con IA</summary>
<p>Una API de IA podría ordenar la ruta según tus preferencias y redactar recomendaciones personalizadas. Por ahora, el cálculo de rutas es automático y no consulta servicios de IA.</p>
</details>
<select id="rHotel" class="hidden"></select><div id="rOut"></div>`;
const streetPanel=document.createElement("aside");
streetPanel.id="rutaCallesPanel";streetPanel.className="box hidden";
streetPanel.innerHTML=`<div class="r-head"><b>Trazar recorrido por calles</b><button type="button" id="rcClose" aria-label="Cerrar trazado">×</button></div>
<p class="road-help">Elige un origen, hasta 3 paradas y un destino. Se ordenarán las paradas para reducir el tiempo por carretera (máximo 5 puntos).</p>
<div class="road-pick-buttons">
  <button type="button" id="rcOrigin">Elegir origen</button>
  <button type="button" id="rcDestination">Elegir destino</button>
  <button type="button" id="rcStop">Añadir parada</button>
</div>
<div id="rcStatus" class="road-status" role="status"></div>
<ol id="rcPoints" class="road-points"></ol>
<button type="button" id="rcCalc" class="road-calc" disabled>Calcular mejor recorrido</button>
<button type="button" id="rcClear" class="road-clear">Limpiar puntos y ruta</button>
<div id="rcOut" class="road-output" aria-live="polite"></div>`;
acciones.append(btn,streetBtn);
document.body.append(acciones,p,streetPanel);
const q=id=>document.getElementById(id);
btn.onclick=()=>{
  desactivarModoMapa();
  streetPanel.classList.add("hidden");
  cancelarSeleccionCalles();
  streetBtn.setAttribute("aria-expanded","false");
  p.classList.toggle("hidden");
};
streetBtn.onclick=()=>{
  p.classList.add("hidden");
  const isOpen=streetPanel.classList.toggle("hidden")===false;
  streetBtn.setAttribute("aria-expanded",String(isOpen));
  if(isOpen)desactivarModoMapa();
  if(!isOpen)cancelarSeleccionCalles();
};
function desactivarModoMapa(){
  modoMapa=false;
  if(typeof S!=="undefined") S.routeSelecting=false;
  q("rMapSel").textContent="Seleccionar lugares directamente en el mapa";
  q("rMapSel").classList.remove("on");
  q("rMapSel").setAttribute("aria-pressed","false");
  q("rMapStatus").classList.add("hidden");
}
q("rX").onclick=()=>{desactivarModoMapa();p.classList.add("hidden");limpiar();};

const km=(a,b)=>{const r=Math.PI/180,h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;return 12742*Math.asin(Math.sqrt(h));};
const hm=m=>{m=Math.round(m);return m<60?`${m} min`:`${Math.floor(m/60)} h ${m%60} min`;};
const reloj=m=>`${String(Math.floor(m/60)%24).padStart(2,"0")}:${String(Math.round(m)%60).padStart(2,"0")}`;
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

function limpiarRecorridoCalles(){
  solicitudCalle++;
  if(map.isStyleLoaded()){
    ["ruta-calles-outline","ruta-calles-line"].forEach(id=>{if(map.getLayer(id))map.removeLayer(id);});
    if(map.getSource("ruta-calles"))map.removeSource("ruta-calles");
  }
  marcadoresCalle.forEach(marker=>marker.remove());
  marcadoresCalle=[];
}
function cancelarSeleccionCalles(){
  rolSeleccionCalle=null;
  map.getCanvas().style.cursor="";
  ["rcOrigin","rcDestination","rcStop"].forEach(id=>{
    q(id).classList.remove("on");
    q(id).setAttribute("aria-pressed","false");
  });
  actualizarPanelCalles();
}
function puntosCalleActuales(){
  return [
    ...(origenCalle?[{...origenCalle,rol:"origin",nombre:"Origen"}]:[]),
    ...paradasCalle.map((point,index)=>({...point,rol:"stop",nombre:`Parada ${index+1}`})),
    ...(destinoCalle?[{...destinoCalle,rol:"destination",nombre:"Destino"}]:[])
  ];
}
function dibujarPuntosCalle(points){
  marcadoresCalle.forEach(marker=>marker.remove());
  marcadoresCalle=[];
  if(!map.isStyleLoaded())return;
  points.forEach((point,index)=>{
    const color=point.rol==="origin"?"#2b8a3e":point.rol==="destination"?"#c92a2a":COL[index%COL.length];
    const marker=new maplibregl.Marker({color})
      .setLngLat([point.lon,point.lat])
      .setPopup(new maplibregl.Popup().setText(`${point.nombre} · ${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`))
      .addTo(map);
    marcadoresCalle.push(marker);
  });
}
function actualizarPanelCalles(){
  const puntos=puntosCalleActuales();
  q("rcPoints").innerHTML=puntos.map(point=>`<li class="road-point">
    <span><b>${point.nombre}</b><small>${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}</small></span>
    <button type="button" data-remove="${point.rol}" data-index="${point.rol==="stop"?paradasCalle.findIndex(stop=>stop.lat===point.lat&&stop.lon===point.lon):""}" aria-label="Quitar ${point.nombre}">×</button>
  </li>`).join("");
  q("rcPoints").querySelectorAll("[data-remove]").forEach(button=>button.onclick=()=>{
    const role=button.dataset.remove;
    if(role==="origin")origenCalle=null;
    else if(role==="destination")destinoCalle=null;
    else paradasCalle.splice(+button.dataset.index,1);
    limpiarRecorridoCalles();
    actualizarPanelCalles();
    dibujarPuntosCalle(puntosCalleActuales());
  });
  q("rcCalc").disabled=!origenCalle||!destinoCalle;
  q("rcStop").disabled=paradasCalle.length>=3;
  q("rcStop").title=paradasCalle.length>=3?"Máximo cinco puntos en total":"Agregar una parada intermedia";
  ["rcOrigin","rcDestination","rcStop"].forEach(id=>q(id).classList.toggle("on",
    id==="rcOrigin"?rolSeleccionCalle==="origin":id==="rcDestination"?rolSeleccionCalle==="destination":rolSeleccionCalle==="stop"));
  ["rcOrigin","rcDestination","rcStop"].forEach(id=>q(id).setAttribute("aria-pressed",String(
    id==="rcOrigin"?rolSeleccionCalle==="origin":id==="rcDestination"?rolSeleccionCalle==="destination":rolSeleccionCalle==="stop")));
  const status={
    origin:"Haz clic en el mapa para marcar el origen.",
    destination:"Haz clic en el mapa para marcar el destino.",
    stop:"Haz clic en el mapa para añadir una parada."
  };
  q("rcStatus").textContent=rolSeleccionCalle?status[rolSeleccionCalle]:
    !origenCalle?"Selecciona un origen para comenzar.":
    !destinoCalle?"Origen listo. Ahora selecciona el destino y, si quieres, agrega paradas.":
    "Listo para calcular. Las paradas se ordenarán para reducir el tiempo de viaje.";
}
function seleccionarPuntoCalle(role){
  if(role==="stop"&&paradasCalle.length>=3){
    showToast("Máximo cinco puntos en total: origen, tres paradas y destino.");
    return;
  }
  if(typeof S!=="undefined"&&S.pickingPoint){
    S.pickingPoint=false;
    document.getElementById("pinBtn").classList.remove("on");
    document.getElementById("pinBtn").setAttribute("aria-pressed","false");
    document.getElementById("hint").classList.add("hidden");
  }
  rolSeleccionCalle=role;
  map.getCanvas().style.cursor="crosshair";
  streetPanel.classList.remove("hidden");
  streetBtn.setAttribute("aria-expanded","true");
  actualizarPanelCalles();
}
function registrarPuntoCalle(lngLat){
  if(!rolSeleccionCalle)return;
  if(rolSeleccionCalle==="stop"&&paradasCalle.length>=3){
    cancelarSeleccionCalles();
    showToast("Máximo cinco puntos en total: origen, tres paradas y destino.");
    return;
  }
  const point={lat:+lngLat.lat,lon:+lngLat.lng};
  const existentes=[origenCalle,destinoCalle,...paradasCalle].filter(Boolean);
  if(existentes.some(existing=>km(existing,point)<.02)){
    showToast("Ese punto ya forma parte del recorrido.");
    return;
  }
  if(rolSeleccionCalle==="origin")origenCalle=point;
  else if(rolSeleccionCalle==="destination")destinoCalle=point;
  else paradasCalle.push(point);
  cancelarSeleccionCalles();
  limpiarRecorridoCalles();
  actualizarPanelCalles();
  dibujarPuntosCalle(puntosCalleActuales());
}
window.RutaCalles={
  estaActivo:()=>Boolean(rolSeleccionCalle),
  agregarPunto:registrarPuntoCalle,
  cancelarSeleccion:cancelarSeleccionCalles
};
q("rcOrigin").onclick=()=>seleccionarPuntoCalle("origin");
q("rcDestination").onclick=()=>seleccionarPuntoCalle("destination");
q("rcStop").onclick=()=>seleccionarPuntoCalle("stop");
q("rcClose").onclick=()=>{
  cancelarSeleccionCalles();
  streetPanel.classList.add("hidden");
  streetBtn.setAttribute("aria-expanded","false");
};
q("rcClear").onclick=()=>{
  origenCalle=null;destinoCalle=null;paradasCalle=[];
  q("rcOut").innerHTML="";
  limpiarRecorridoCalles();
  actualizarPanelCalles();
};
actualizarPanelCalles();

function limpiar(){
  turno++;
  marcas.forEach(m=>m.remove());marcas=[];
  capas.forEach(id=>{if(map.getLayer(id))map.removeLayer(id);if(map.getSource(id))map.removeSource(id);});capas=[];
}
function cambiar(){limpiar();hoteles=[];q("rHotel").classList.add("hidden");q("rOut").innerHTML="";pintar();}
function agregar(a){
  if(!a||a.lat==null)return showToast("Primero marca un lugar turístico en el mapa.");
  if(lugares.length>=MAX)return showToast("Máximo 5 lugares.");
  if(lugares.some(l=>l.nombre===a.nombre&&l.lat===a.lat))return showToast("Ese lugar ya está en tu ruta.");
  lugares.push({nombre:a.nombre,lat:+a.lat,lon:+a.lon,dia:1,horas:2});
  distribuirDias();
  cambiar();
  showToast(`${a.nombre} agregado a la ruta.`);
}
function pintar(){
  q("rList").innerHTML=lugares.map((l,i)=>`<div class="r-item" data-i="${i}"><b>${i+1}. ${esc(l.nombre)}</b>
  <label>Día <input data-k="dia" type="number" min="1" max="5" value="${l.dia}"></label>
  <label>Horas de visita <input data-k="horas" type="number" min="0.5" step="0.5" value="${l.horas}"></label>
  <button type="button">Quitar</button></div>`).join("");
  q("rList").querySelectorAll(".r-item").forEach(d=>{
    const i=+d.dataset.i;
    d.querySelector("button").onclick=()=>{lugares.splice(i,1);cambiar();};
    d.querySelectorAll("input").forEach(x=>x.onchange=()=>{lugares[i][x.dataset.k]=+x.value||1;cambiar();});
  });
}
function distribuirDias(){
  const porDia=Math.max(1,Math.min(MAX,+q("rPorDia").value||2));
  lugares.forEach((l,i)=>{l.dia=1+Math.floor(i/porDia);});
}
q("rSel").onclick=()=>agregar(S.sel&&S.sel.nombre!=="Punto seleccionado"?S.sel:null);
q("rMapSel").onclick=()=>{
  modoMapa=!modoMapa;
  S.routeSelecting=modoMapa;
  q("rMapSel").textContent=modoMapa?"✓ Selección activa · haz clic en lugares":"Seleccionar lugares directamente en el mapa";
  q("rMapSel").classList.toggle("on",modoMapa);
  q("rMapSel").setAttribute("aria-pressed",String(modoMapa));
  q("rMapStatus").textContent=modoMapa
    ?"Modo selección activo: haz clic en los puntos rojos del mapa. Pulsa de nuevo o Esc para terminar."
    :"Modo selección activo: haz clic en los puntos rojos del mapa";
  q("rMapStatus").classList.toggle("hidden",!modoMapa);
};
q("rPorDia").onchange=()=>{distribuirDias();pintar();if(hoteles.length)trazar();};
window.RutaSeleccion={
  agregar,
  estaActivo:()=>modoMapa,
  cancelar:desactivarModoMapa
};
q("rQ").oninput=async()=>{
  try{todos=todos||await api("/data/atractivos.json");}catch(e){return showToast("No se pudieron leer los lugares.");}
  const t=norm(q("rQ").value.trim()),box=q("rSug");box.innerHTML="";
  if(t.length<3)return;
  todos.filter(a=>norm(a.nombre).includes(t)).slice(0,8).forEach(a=>{
    const b=document.createElement("button");b.type="button";
    b.textContent=`${a.nombre} (${a.departamento||""})`;
    b.onclick=()=>{agregar(a);q("rQ").value="";box.innerHTML="";};
    box.appendChild(b);
  });
};
q("rCalc").onclick=async()=>{
  if(!lugares.length)return showToast("Agrega al menos un lugar.");
  const la=lugares.map(l=>l.lat),lo=lugares.map(l=>l.lon);
  q("rOut").textContent="Buscando hoteles…";
  try{
    const centro={lat:la.reduce((s,v)=>s+v,0)/la.length,lon:lo.reduce((s,v)=>s+v,0)/lo.length};
    let lista=[];
    for(const m of [0.05,0.3,1]){
      const r=await api("/api/alojamientos/area?"+new URLSearchParams({min_lat:Math.min(...la)-m,max_lat:Math.max(...la)+m,min_lon:Math.min(...lo)-m,max_lon:Math.max(...lo)+m,limit:10000}));
      lista=r.resultados.filter(h=>h.tipo==="hotel");
      if(lista.length<2)lista=[...lista,...r.resultados.filter(h=>h.tipo==="hostal")];
      if(lista.length>=2)break;
    }
    if(!lista.length){q("rOut").textContent="No encontré hoteles cerca de esos lugares.";return;}
    const distanciaAlCentro=h=>km(h,centro);
    const distanciaATodos=h=>lugares.reduce((s,l)=>s+km(h,l),0);
    hoteles=lista.sort((a,b)=>distanciaAlCentro(a)-distanciaAlCentro(b)||distanciaATodos(a)-distanciaATodos(b)).slice(0,2);
    q("rHotel").innerHTML=hoteles.map((h,i)=>{
      const distancia=distanciaAlCentro(h).toFixed(1);
      return `<option value="${i}">${i?"Otra opción":"Hotel ideal"}: ${esc(h.nombre)} (${distancia} km del punto medio)</option>`;
    }).join("");
    q("rHotel").classList.remove("hidden");
    await trazar();
  }catch(e){q("rOut").textContent="No se pudo calcular: "+e.message;}
};
q("rHotel").onchange=q("rIni").onchange=q("rMax").onchange=()=>{if(hoteles.length)trazar();};

function marcar(o,texto,color){
  const m=new maplibregl.Marker({color}).setLngLat([o.lon,o.lat]).setPopup(new maplibregl.Popup().setText(texto)).addTo(map);
  m._rutaTipo=texto.startsWith("Hotel:")?"hotel":"atractivo";
  marcas.push(m);
  sincronizarMarcadoresRuta();
}
function sincronizarMarcadoresRuta(){
  if(typeof map==="undefined")return;
  const zoom=map.getZoom();
  marcas.forEach(m=>{
    const visible=m._rutaTipo==="hotel"?zoom>=11:zoom>=6.5;
    m.getElement().style.display=visible?"":"none";
  });
}
map.on("zoom",sincronizarMarcadoresRuta);
async function trazar(){
  limpiar();const yo=turno,h=hoteles[+q("rHotel").value||0],out=q("rOut");
  const [hh,mm]=(q("rIni").value||"08:00").split(":").map(Number);
  marcar(h,"Hotel: "+h.nombre,"#111");
  const caja=new maplibregl.LngLatBounds([h.lon,h.lat],[h.lon,h.lat]);
  const centro={lat:lugares.reduce((s,l)=>s+l.lat,0)/lugares.length,lon:lugares.reduce((s,l)=>s+l.lon,0)/lugares.length};
  let html=`<p><b>Hotel recomendado por cercanía al punto medio</b>: ${km(h,centro).toFixed(1)} km.<br>Distancia desde el hotel a los lugares, del más cercano al más lejano:<br>${[...lugares].sort((a,b)=>km(h,a)-km(h,b)).map(l=>`${esc(l.nombre)}: ${km(h,l).toFixed(1)} km`).join("<br>")}</p>`;
  out.textContent="Trazando rutas…";
  for(const dia of [...new Set(lugares.map(l=>l.dia))].sort()){
    const quedan=lugares.filter(l=>l.dia===dia),orden=[];let act=h;
    while(quedan.length){
      let mejor=null,menor=Infinity;
      for(const candidato of quedan){
        try{
          const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${act.lon},${act.lat};${candidato.lon},${candidato.lat}?overview=false`);
          const datos=await r.json();
          const ruta=datos.routes&&datos.routes[0];
          const costo=ruta?ruta.duration:km(act,candidato)*180/100;
          if(costo<menor){menor=costo;mejor=candidato;}
        }catch(_){
          const costo=km(act,candidato)*180/100;
          if(costo<menor){menor=costo;mejor=candidato;}
        }
      }
      orden.push(mejor);act=mejor;
      quedan.splice(quedan.indexOf(mejor),1);
    }
    const paradas=[h];
    orden.forEach(l=>paradas.push(l));
    paradas.push(h);
    let ruta;
    try{
      const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${paradas.map(x=>x.lon+","+x.lat).join(";")}?overview=full&geometries=geojson`);
      ruta=(await r.json()).routes[0];
      if(!ruta)throw new Error();
    }catch(e){html+=`<h4>Día ${dia}</h4><p>No hay ruta disponible por carretera (revisa tu internet; a islas no llega).</p>`;continue;}
    if(yo!==turno)return;
    const id="ruta-"+dia,color=COL[(dia-1)%5];
    map.addSource(id,{type:"geojson",data:{type:"Feature",geometry:ruta.geometry}});
    map.addLayer({id,type:"line",source:id,layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":color,"line-width":5,"line-opacity":.85}});
    capas.push(id);ruta.geometry.coordinates.forEach(c=>caja.extend(c));
    let t=hh*60+mm,filas="",visitas=0;
    ruta.legs.forEach((leg,i)=>{
      const a=paradas[i],b=paradas[i+1],min=leg.duration/60;
      filas+=`<li>${reloj(t)} ${esc(a.nombre)} → ${esc(b.nombre)}: ${(leg.distance/1000).toFixed(1)} km, ${hm(min)}</li>`;
      t+=min;
      if(b!==h){
        const visita=b.horas*60;
        visitas+=visita;
        filas+=`<li>${reloj(t)} Visita a ${esc(b.nombre)}: ${hm(visita)}</li>`;
        t+=visita;
        marcar(b,`Día ${dia}: ${b.nombre}`,color);
      }
    });
    const usado=t-(hh*60+mm),libre=(+q("rMax").value||10)*60;
    html+=`<h4 style="color:${color}">Día ${dia}</h4><ul>${filas}</ul><p><b>Resumen:</b> ${ruta.distance/1000>=100?Math.round(ruta.distance/1000): (ruta.distance/1000).toFixed(1)} km por carretera · ${hm(ruta.duration/60)} de traslado · ${hm(visitas)} de visitas.<br><b>Hora estimada de regreso:</b> ${reloj(t)}.<br><span class="${usado<=libre?"r-alcanza":"r-no-alcanza"}"><b>${usado<=libre?"Sí alcanza el día":"No alcanza el día"}</b>: necesitas ${hm(usado)} y tienes ${hm(libre)} disponibles.</span></p>`;
  }
  out.innerHTML=html+"<p>Tiempos estimados en auto, sin tráfico.</p>";
  map.fitBounds(caja,{padding:70,maxZoom:15});
}

async function ordenarParadasPorCalle(points){
  if(paradasCalle.length===0)return points;
  const coordinates=points.map(point=>`${point.lon},${point.lat}`).join(";");
  const response=await fetch(`https://router.project-osrm.org/table/v1/driving/${coordinates}?annotations=duration`);
  if(!response.ok)throw new Error(`El servicio de rutas respondió ${response.status}.`);
  const table=await response.json();
  if(table.code!=="Ok"||!table.durations)throw new Error(table.message||"No se pudo ordenar las paradas por carretera.");

  let bestOrder=null,bestDuration=Infinity;
  function search(remaining,order){
    if(remaining.length===0){
      const path=[0,...order,points.length-1];
      let total=0;
      for(let i=0;i<path.length-1;i++){
        const duration=table.durations[path[i]][path[i+1]];
        if(typeof duration!=="number")return;
        total+=duration;
      }
      if(total<bestDuration){bestDuration=total;bestOrder=path;}
      return;
    }
    remaining.forEach((value,index)=>{
      search(remaining.filter((_,i)=>i!==index),[...order,value]);
    });
  }
  search(points.slice(1,-1).map((_,index)=>index+1),[]);
  if(!bestOrder)throw new Error("No hay un recorrido por carretera que conecte todos los puntos.");
  return bestOrder.map(index=>points[index]);
}

async function calcularRecorridoCalles(){
  if(!origenCalle||!destinoCalle)return;
  limpiarRecorridoCalles();
  const requestId=solicitudCalle;
  q("rcCalc").disabled=true;
  q("rcOut").textContent="Buscando el mejor recorrido por carretera…";
  const points=[
    {...origenCalle,rol:"origin",nombre:"Origen"},
    ...paradasCalle.map((point,index)=>({...point,rol:"stop",nombre:`Parada ${index+1}`})),
    {...destinoCalle,rol:"destination",nombre:"Destino"}
  ];
  dibujarPuntosCalle(points);
  try{
    const ordered=await ordenarParadasPorCalle(points);
    if(requestId!==solicitudCalle)return;
    const coordinates=ordered.map(point=>`${point.lon},${point.lat}`).join(";");
    const response=await fetch(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson`);
    if(!response.ok)throw new Error(`El servicio de rutas respondió ${response.status}.`);
    const data=await response.json();
    const route=data.routes&&data.routes[0];
    if(data.code!=="Ok"||!route)throw new Error(data.message||"No se encontró una ruta por calles entre esos puntos.");
    if(requestId!==solicitudCalle)return;

    map.addSource("ruta-calles",{type:"geojson",data:{type:"Feature",properties:{},geometry:route.geometry}});
    map.addLayer({id:"ruta-calles-outline",type:"line",source:"ruta-calles",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#20251d","line-width":9,"line-opacity":.8}});
    map.addLayer({id:"ruta-calles-line",type:"line",source:"ruta-calles",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#e6b746","line-width":5,"line-opacity":.98}});
    marcadoresCalle.forEach(marker=>marker.remove());
    marcadoresCalle=[];
    ordered.forEach((point,index)=>{
      const color=point.rol==="origin"?"#2b8a3e":point.rol==="destination"?"#c92a2a":COL[index%COL.length];
      const marker=new maplibregl.Marker({color})
        .setLngLat([point.lon,point.lat])
        .setPopup(new maplibregl.Popup().setText(`${point.nombre} · ${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`))
        .addTo(map);
      marcadoresCalle.push(marker);
    });
    const bounds=new maplibregl.LngLatBounds([ordered[0].lon,ordered[0].lat],[ordered[0].lon,ordered[0].lat]);
    route.geometry.coordinates.forEach(coordinate=>bounds.extend(coordinate));
    const legs=route.legs.map((leg,index)=>`<li><b>${esc(ordered[index].nombre)} → ${esc(ordered[index+1].nombre)}</b><small>${(leg.distance/1000).toFixed(1)} km · ${hm(leg.duration/60)}</small></li>`).join("");
    q("rcOut").innerHTML=`<div class="road-result"><b>Mejor recorrido por calles</b><p>${(route.distance/1000).toFixed(1)} km · ${hm(route.duration/60)} en auto</p><ol>${legs}</ol></div>`;
    map.fitBounds(bounds,{padding:75,maxZoom:15});
  }catch(error){
    if(requestId===solicitudCalle)q("rcOut").textContent="No se pudo calcular el recorrido: "+error.message;
  }finally{
    if(requestId===solicitudCalle)actualizarPanelCalles();
  }
}
q("rcCalc").onclick=calcularRecorridoCalles;
})();

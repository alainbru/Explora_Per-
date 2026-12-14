// Fuentes cartograficas separadas del codigo principal (sustituibles).
// Respeta atribuciones. Las teselas publicas de OSM tienen limites de uso: para produccion usar un proveedor propio.
window.CFG = {
  base: {
    tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
    tileSize: 256,
    maxzoom: 19,
    attribution: "© OpenStreetMap contributors"
  },
  styles: {
    osm: {
      label: "Estándar",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors"
    },
    voyager: {
      label: "Claro",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors"
    },
    dark: {
      label: "Oscuro",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors"
    },
    sat: {
      label: "Satélite",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 18,
      attribution: "Tiles © Esri"
    }
  },
  dem: {
    tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
    tileSize: 256,
    encoding: "terrarium",
    maxzoom: 14,
    attribution: "Terrain: Mapzen/AWS Terrain Tiles"
  },
  quickDestinations: [
    { name: "Cusco", lat: -13.5319, lon: -71.9675, zoom: 11.5 },
    { name: "Puno · Titicaca", lat: -15.8402, lon: -70.0219, zoom: 11.2 },
    { name: "Arequipa", lat: -16.4090, lon: -71.5375, zoom: 11.5 },
    { name: "Lima", lat: -12.0464, lon: -77.0428, zoom: 11.5 },
    { name: "Huaraz", lat: -9.5261, lon: -77.5288, zoom: 11.2 },
    { name: "Paracas", lat: -13.8350, lon: -76.2508, zoom: 12.0 },
    { name: "Iquitos", lat: -3.7491, lon: -73.2538, zoom: 11.8 },
    { name: "Trujillo", lat: -8.1116, lon: -79.0287, zoom: 11.8 }
  ],
  center: [-70.0219, -15.8402],
  zoom: 15,
  exaggeration: 1.5
};

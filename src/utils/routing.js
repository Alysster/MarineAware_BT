const haversineKm = ([lat1, lon1], [lat2, lon2]) => {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Ports shown in dropdowns
export const PORTS = {
  rotterdam:     { pos: [51.9,  4.5],   name: 'Rotterdam, Netherlands' },
  lehavre:       { pos: [49.5,  0.1],   name: 'Le Havre, France' },
  hamburg:       { pos: [53.5,  9.9],   name: 'Hamburg, Germany' },
  antwerp:       { pos: [51.2,  4.4],   name: 'Antwerp, Belgium' },
  london:        { pos: [51.5,  0.1],   name: 'London, UK' },
  copenhagen:    { pos: [55.7, 12.6],   name: 'Copenhagen, Denmark' },
  stockholm:     { pos: [59.3, 18.1],   name: 'Stockholm, Sweden' },
  tallinn:       { pos: [59.4, 24.7],   name: 'Tallinn, Estonia' },
  stavanger:     { pos: [59.0,  5.7],   name: 'Stavanger, Norway' },
  dublin:        { pos: [53.3, -6.2],   name: 'Dublin, Ireland' },
  lisbon:        { pos: [38.7, -9.1],   name: 'Lisbon, Portugal' },
  casablanca:    { pos: [33.6, -7.6],   name: 'Casablanca, Morocco' },
  tangier:       { pos: [35.8, -5.8],   name: 'Tangier, Morocco' },
  las_palmas:    { pos: [28.1,-15.4],   name: 'Las Palmas, Spain' },
  palma:         { pos: [39.6,  2.6],   name: 'Palma de Mallorca, Spain' },
  piraeus:       { pos: [37.9, 23.7],   name: 'Piraeus, Greece' },
  alexandria:    { pos: [31.2, 29.9],   name: 'Alexandria, Egypt' },
  port_said:     { pos: [31.3, 32.3],   name: 'Port Said, Egypt' },
  novorossiysk:  { pos: [44.7, 37.8],   name: 'Novorossiysk, Russia' },
  cape_town:     { pos: [-33.9, 18.4],  name: 'Cape Town, South Africa' },
  port_elizabeth:{ pos: [-33.9, 25.6],  name: 'Port Elizabeth, South Africa' },
  mombasa:       { pos: [ -4.0, 39.7],  name: 'Mombasa, Kenya' },
  dubai:         { pos: [25.1, 55.1],   name: 'Dubai, UAE' },
  muscat:        { pos: [23.6, 58.4],   name: 'Muscat, Oman' },
  salalah:       { pos: [17.0, 54.1],   name: 'Salalah, Oman' },
  mumbai:        { pos: [18.9, 72.8],   name: 'Mumbai, India' },
  chennai:       { pos: [13.1, 80.3],   name: 'Chennai, India' },
  paradip:       { pos: [20.3, 86.7],   name: 'Paradip, India' },
  singapore:     { pos: [ 1.3,103.8],   name: 'Singapore' },
  kaohsiung:     { pos: [22.6,120.3],   name: 'Kaohsiung, Taiwan' },
  shanghai:      { pos: [31.2,121.5],   name: 'Shanghai, China' },
  busan:         { pos: [35.1,129.1],   name: 'Busan, South Korea' },
  fukuoka:       { pos: [33.6,130.4],   name: 'Fukuoka, Japan' },
  tokyo:         { pos: [35.5,139.7],   name: 'Tokyo, Japan' },
  sydney:        { pos: [-33.9,151.2],  name: 'Sydney, Australia' },
  noumea:        { pos: [-22.3,166.5],  name: 'Nouméa, New Caledonia' },
  honolulu:      { pos: [21.3,-157.9],  name: 'Honolulu, USA' },
  los_angeles:   { pos: [33.7,-118.2],  name: 'Los Angeles, USA' },
  houston:       { pos: [29.7, -94.8],  name: 'Houston, USA' },
  miami:         { pos: [25.8, -80.2],  name: 'Miami, USA' },
  new_york:      { pos: [40.7, -74.0],  name: 'New York, USA' },
  balboa:        { pos: [ 9.0, -79.5],  name: 'Balboa, Panama' },
  port_spain:    { pos: [10.7, -61.5],  name: 'Port of Spain, Trinidad' },
  buenos_aires:  { pos: [-34.6, -58.4], name: 'Buenos Aires, Argentina' },
};

// All graph nodes (ports + routing waypoints)
const WAYPOINTS = {
  ...PORTS,
  dover:         { pos: [51.1,  1.5],   name: 'Dover Strait' },
  gibraltar:     { pos: [36.0, -5.4],   name: 'Gibraltar' },
  suez_n:        { pos: [31.3, 32.3],   name: 'Suez North' },
  suez_s:        { pos: [27.5, 34.0],   name: 'Suez South' },
  bab:           { pos: [11.5, 43.3],   name: 'Bab el-Mandeb' },
  hormuz:        { pos: [26.5, 56.5],   name: 'Strait of Hormuz' },
  malacca:       { pos: [ 2.5,101.0],   name: 'Malacca Strait' },
  cape_good:     { pos: [-34.2, 18.5],  name: 'Cape of Good Hope' },
  cape_horn:     { pos: [-55.9, -67.3], name: 'Cape Horn' },
  panama_a:      { pos: [ 9.3, -79.9],  name: 'Panama Atlantic' },
  panama_p:      { pos: [ 8.9, -79.5],  name: 'Panama Pacific' },
  n_atlantic:    { pos: [45.0, -30.0],  name: 'N Atlantic' },
  s_atlantic_w:  { pos: [-20.0,-35.0],  name: 'S Atlantic W' },
  s_atlantic_e:  { pos: [-20.0, 10.0],  name: 'S Atlantic E' },
  w_africa:      { pos: [  5.0,-10.0],  name: 'W Africa' },
  ind_ocean_w:   { pos: [-10.0, 60.0],  name: 'Indian Ocean W' },
  ind_ocean_e:   { pos: [-10.0, 90.0],  name: 'Indian Ocean E' },
  med_central:   { pos: [36.0, 15.0],   name: 'Mediterranean' },
  med_east:      { pos: [34.0, 28.0],   name: 'E Mediterranean' },
  black_sea:     { pos: [43.0, 35.0],   name: 'Black Sea' },
  n_sea:         { pos: [56.0,  3.0],   name: 'North Sea' },
  baltic:        { pos: [57.0, 19.0],   name: 'Baltic' },
  irish_sea:     { pos: [53.5, -5.0],   name: 'Irish Sea' },
  pac_n:         { pos: [40.0,175.0],   name: 'N Pacific' },
  pac_s:         { pos: [-25.0,175.0],  name: 'S Pacific' },
  pac_e:         { pos: [10.0,-120.0],  name: 'E Pacific' },
};

const EDGES = [
  // Northern Europe
  ['rotterdam','dover'],['rotterdam','n_sea'],['rotterdam','antwerp'],
  ['lehavre','dover'],['lehavre','n_atlantic'],
  ['hamburg','n_sea'],['hamburg','dover'],['hamburg','baltic'],
  ['antwerp','dover'],['london','dover'],
  ['n_sea','dover'],['n_sea','copenhagen'],['n_sea','stavanger'],
  ['copenhagen','baltic'],['stockholm','baltic'],['tallinn','baltic'],
  ['stavanger','n_atlantic'],
  ['dover','n_atlantic'],['dover','irish_sea'],
  ['dublin','irish_sea'],['irish_sea','n_atlantic'],

  // Atlantic
  ['n_atlantic','new_york'],['n_atlantic','gibraltar'],['n_atlantic','w_africa'],
  ['lisbon','gibraltar'],['lisbon','n_atlantic'],
  ['tangier','gibraltar'],['casablanca','gibraltar'],['casablanca','las_palmas'],
  ['las_palmas','w_africa'],['las_palmas','gibraltar'],
  ['new_york','miami'],['new_york','panama_a'],
  ['miami','houston'],['miami','panama_a'],['houston','panama_a'],
  ['port_spain','panama_a'],['port_spain','n_atlantic'],

  // S Atlantic
  ['w_africa','s_atlantic_e'],['w_africa','s_atlantic_w'],
  ['s_atlantic_w','buenos_aires'],['s_atlantic_w','cape_horn'],
  ['s_atlantic_e','cape_good'],['buenos_aires','cape_horn'],

  // Cape of Good Hope
  ['cape_good','cape_town'],['cape_good','port_elizabeth'],
  ['cape_good','ind_ocean_w'],['cape_good','s_atlantic_e'],

  // Mediterranean
  ['gibraltar','med_central'],['med_central','palma'],['med_central','piraeus'],
  ['med_central','med_east'],['palma','gibraltar'],
  ['piraeus','med_east'],['piraeus','alexandria'],
  ['med_east','suez_n'],['med_east','black_sea'],
  ['black_sea','novorossiysk'],
  ['suez_n','port_said'],['suez_n','alexandria'],['suez_n','suez_s'],

  // Red Sea → Indian Ocean
  ['suez_s','bab'],['bab','ind_ocean_w'],['bab','hormuz'],
  ['bab','mombasa'],['bab','salalah'],
  ['hormuz','dubai'],['hormuz','muscat'],['salalah','mumbai'],
  ['mombasa','ind_ocean_w'],

  // Indian Ocean
  ['ind_ocean_w','mumbai'],['ind_ocean_w','ind_ocean_e'],
  ['mumbai','chennai'],['mumbai','ind_ocean_e'],
  ['chennai','paradip'],['chennai','ind_ocean_e'],
  ['paradip','ind_ocean_e'],['ind_ocean_e','malacca'],

  // SE Asia
  ['malacca','singapore'],['singapore','kaohsiung'],
  ['singapore','sydney'],['kaohsiung','shanghai'],['kaohsiung','tokyo'],
  ['shanghai','tokyo'],['shanghai','busan'],
  ['busan','tokyo'],['busan','fukuoka'],['tokyo','fukuoka'],

  // Pacific
  ['tokyo','pac_n'],['tokyo','sydney'],['tokyo','honolulu'],
  ['pac_n','los_angeles'],['pac_n','honolulu'],
  ['honolulu','los_angeles'],['honolulu','pac_e'],
  ['los_angeles','panama_p'],['pac_e','panama_p'],
  ['panama_p','panama_a'],['panama_p','pac_s'],['balboa','panama_p'],
  ['pac_s','sydney'],['pac_s','noumea'],['pac_s','cape_horn'],
  ['sydney','noumea'],
];

const adjacency = {};
EDGES.forEach(([a, b]) => {
  if (!adjacency[a]) adjacency[a] = [];
  if (!adjacency[b]) adjacency[b] = [];
  if (!adjacency[a].includes(b)) adjacency[a].push(b);
  if (!adjacency[b].includes(a)) adjacency[b].push(a);
});

// Dijkstra's shortest path between two waypoint keys
export const buildRoute = (fromKey, toKey) => {
  if (!WAYPOINTS[fromKey] || !WAYPOINTS[toKey]) return [];
  if (fromKey === toKey) return [WAYPOINTS[fromKey].pos];

  const dist = {};
  const prev = {};
  const unvisited = new Set(Object.keys(WAYPOINTS));
  Object.keys(WAYPOINTS).forEach(k => { dist[k] = Infinity; });
  dist[fromKey] = 0;

  while (unvisited.size > 0) {
    let u = null;
    unvisited.forEach(k => { if (u === null || dist[k] < dist[u]) u = k; });
    if (u === toKey || dist[u] === Infinity) break;
    unvisited.delete(u);
    (adjacency[u] || []).forEach(v => {
      if (!unvisited.has(v)) return;
      const alt = dist[u] + haversineKm(WAYPOINTS[u].pos, WAYPOINTS[v].pos);
      if (alt < dist[v]) { dist[v] = alt; prev[v] = u; }
    });
  }

  const path = [];
  let cur = toKey;
  while (cur) { path.unshift(WAYPOINTS[cur].pos); cur = prev[cur]; }

  return path.length > 1 ? path : [WAYPOINTS[fromKey].pos, WAYPOINTS[toKey].pos];
};

// Returns the key of the nearest waypoint to a lat/lon position
export const findNearestKey = (pos) => {
  let nearest = null, minDist = Infinity;
  Object.entries(WAYPOINTS).forEach(([key, wp]) => {
    const d = haversineKm(pos, wp.pos);
    if (d < minDist) { minDist = d; nearest = key; }
  });
  return nearest;
};

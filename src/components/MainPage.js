import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMapEvents, useMap, Polygon, Tooltip } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/MainPage.css';
import { detectCollisions, haversineKm } from '../utils/collision';
import { buildRoute, findNearestKey } from '../utils/routing';

const SHIP_COLORS = ['red', 'blue', 'green', 'deeppink', 'black'];

const interpolateTrajectory = (traj, steps = 10) => {
  const result = [];
  for (let i = 0; i < traj.length - 1; i++) {
    const [lat1, lon1] = traj[i];
    const [lat2, lon2] = traj[i + 1];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      result.push([lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t]);
    }
  }
  result.push(traj[traj.length - 1]);
  return result;
};

const RAW_DEFAULT_TRAJECTORIES = [
  [[25, -35], [27, -30], [29, -25], [31, -20]],
  [[5, 65], [7, 68], [9, 71], [11, 74]],
  [[-10, 40], [-8, 45], [-6, 50], [-4, 55]],
  [[30, 148], [32, 152], [34, 156]],
  [[45, -50], [47, -45], [49, -40]],
];
const DEFAULT_TRAJECTORIES = RAW_DEFAULT_TRAJECTORIES.map(t => interpolateTrajectory(t));

const VTS_ZONES = [
  {
    id: 'lehavre',
    name: 'Le Havre VTS',
    color: '#64ffda',
    polygon: [[48.0, -4.0], [48.0, 3.0], [52.0, 3.0], [52.0, -4.0]],
    bounds: { minLat: 48.0, maxLat: 52.0, minLon: -4.0, maxLon: 3.0 },
    labelPos: [50.2, -0.8],
  },
  {
    id: 'rotterdam',
    name: 'Rotterdam VTS',
    color: '#64b5f6',
    polygon: [[51.5, 3.0], [51.5, 5.5], [53.5, 5.5], [53.5, 3.0]],
    bounds: { minLat: 51.5, maxLat: 53.5, minLon: 3.0, maxLon: 5.5 },
    labelPos: [52.6, 4.2],
  },
  {
    id: 'hamburg',
    name: 'Hamburg / Elbe VTS',
    color: '#ce93d8',
    polygon: [[53.4, 7.5], [53.4, 10.5], [54.8, 10.5], [54.8, 7.5]],
    bounds: { minLat: 53.4, maxLat: 54.8, minLon: 7.5, maxLon: 10.5 },
    labelPos: [54.1, 9.0],
  },
  {
    id: 'singapore',
    name: 'Singapore VTS',
    color: '#ffb74d',
    polygon: [[1.0, 103.4], [1.0, 104.8], [1.6, 104.8], [1.6, 103.4]],
    bounds: { minLat: 1.0, maxLat: 1.6, minLon: 103.4, maxLon: 104.8 },
    labelPos: [1.3, 104.1],
  },
];

const isShipInZone = (pos, zone) =>
  pos &&
  pos[0] >= zone.bounds.minLat && pos[0] <= zone.bounds.maxLat &&
  pos[1] >= zone.bounds.minLon && pos[1] <= zone.bounds.maxLon;

const SEED_REQUESTS = [
  {
    id: 'sr1', type: 'add', shipName: 'Nordic Spirit',
    mmsi: '257112233', imoNumber: 'IMO 9312345', flag: 'Norway',
    shipType: 'Cargo', callSign: 'LMNO9', grossTonnage: '42500',
    origin: 'Stavanger, Norway', destination: 'Le Havre, France',
    eta: '15 May 2026', submittedBy: 'leharve91', time: '10:32', status: 'pending',
  },
  {
    id: 'sr2', type: 'edit', shipName: 'Atlantic Dawn',
    mmsi: '235667788', imoNumber: 'IMO 9445678', flag: 'United Kingdom', shipType: 'Tanker',
    changes: [
      { field: 'ETA', from: '12 May 2026', to: '14 May 2026' },
      { field: 'Status', from: 'Underway', to: 'At Anchor' },
    ],
    submittedBy: 'leharve91', time: '09:15', status: 'pending',
  },
  {
    id: 'sr3', type: 'delete', shipName: 'Brest Carrier',
    mmsi: '228445566', imoNumber: 'IMO 9556789', flag: 'France', shipType: 'Cargo',
    reason: 'Vessel permanently decommissioned',
    submittedBy: 'leharve91', time: '08:47', status: 'pending',
  },
];

const calculateBearing = (from, to) => {
  const toRad = d => d * Math.PI / 180;
  const toDeg = r => r * 180 / Math.PI;
  const [lat1, lon1] = from;
  const [lat2, lon2] = to;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
            Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
};

const destinationPoint = ([lat, lon], bearingDeg, distKm) => {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const toDeg = r => r * 180 / Math.PI;
  const lat1 = toRad(lat), lon1 = toRad(lon), b = toRad(bearingDeg), d = distKm / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lon2 = lon1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [toDeg(lat2), toDeg(lon2)];
};

const createShipIcon = (color, bearing) => L.divIcon({
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 20 20" style="transform:rotate(${bearing}deg);display:block;">
    <polygon points="10,1 19,19 10,14 1,19" fill="${color}" stroke="white" stroke-width="1.5"/>
  </svg>`,
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const ships = [
  {
    id: 1,
    name: 'Ocean Explorer',
    mmsi: '352678901',
    imoNumber: 'IMO 9234567',
    flag: 'Panama',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Le Havre, France',
    eta: '14 May 2026',
    image: '/1.jpg',
    trajectory: [
      [30.000, -40.000],[33.000, -35.000],[37.000, -27.000],[41.000, -20.000],
      [44.000, -13.000],[46.000, -7.000],[48.000, -5.500],[49.500, -2.500],
      [49.700, -1.000],[49.490, 0.107],
    ],
  },
  {
    id: 2,
    name: 'Pacific Voyager',
    mmsi: '538234567',
    imoNumber: 'IMO 9345678',
    flag: 'Marshall Islands',
    type: 'Tanker',
    status: 'Underway',
    destination: 'Buenos Aires, Argentina',
    eta: '25 May 2026',
    image: '/2.jpg',
    trajectory: [
      [-20.000, -150.000],[-28.000, -130.000],[-38.000, -110.000],[-48.000, -90.000],
      [-54.000, -75.000],[-56.000, -68.000],[-52.000, -62.000],[-46.000, -60.000],
      [-40.000, -57.000],[-34.600, -58.400],
    ],
  },
  {
    id: 3,
    name: 'Caribbean Cruiser',
    mmsi: '636123456',
    imoNumber: 'IMO 9456789',
    flag: 'Liberia',
    type: 'Cruise',
    status: 'Underway',
    destination: 'Sotra, Norway',
    eta: '22 May 2026',
    image: '/3.jpg',
    trajectory: [
      [18.000, -66.000],[23.000, -60.000],[30.000, -52.000],[38.000, -42.000],
      [45.000, -30.000],[52.000, -18.000],[57.000, -10.000],[59.500, -5.000],
      [59.500, 0.000],[60.000, 3.000],[60.350, 5.120],
    ],
  },
  {
    id: 4,
    name: 'North Sea Navigator',
    mmsi: '235678234',
    imoNumber: 'IMO 9567890',
    flag: 'United Kingdom',
    type: 'Fishing',
    status: 'Underway',
    destination: 'Seaford, UK',
    eta: '9 May 2026',
    image: '/4.jpg',
    trajectory: [
      [58.000, 2.000],[56.000, 2.500],[54.000, 2.000],[52.500, 1.800],
      [51.500, 1.500],[50.770, 0.100],
    ],
  },
  {
    id: 5,
    name: 'Shoreline Trader',
    mmsi: '244567891',
    imoNumber: 'IMO 9678901',
    flag: 'Netherlands',
    type: 'Container',
    status: 'Underway',
    destination: 'Le Havre, France',
    eta: '10 May 2026',
    image: '/5.jpg',
    trajectory: [
      [60.500, -1.100],[57.500, -0.500],[54.500, 0.500],[52.000, 1.500],
      [51.000, 1.800],[50.200, 0.800],[49.490, 0.107],
    ],
  },
  {
    id: 6,
    name: 'Sky Voyager',
    mmsi: '352234890',
    imoNumber: 'IMO 9789012',
    flag: 'Panama',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Sydney, Australia',
    eta: '17 May 2026',
    image: '/2.jpg',
    trajectory: [
      [-20.000, 110.000],[-30.000, 112.000],[-36.000, 118.000],[-38.000, 128.000],
      [-38.000, 140.000],[-39.000, 147.000],[-37.000, 150.000],[-35.000, 151.000],
      [-33.870, 151.210],
    ],
  },
  {
    id: 7,
    name: 'Polar Adventurer',
    mmsi: '257345678',
    imoNumber: 'IMO 9890123',
    flag: 'Norway',
    type: 'Research',
    status: 'Underway',
    destination: 'Arctic Circle, Canada',
    eta: '16 May 2026',
    image: '/3.jpg',
    trajectory: [
      [70.000, -60.000],[72.000, -56.000],[75.000, -65.000],[78.000, -68.000],
      [80.000, -65.000],[82.000, -62.000],[82.500, -62.350],
    ],
  },
  {
    id: 8,
    name: 'Bay Drifter',
    mmsi: '419456789',
    imoNumber: 'IMO 9901234',
    flag: 'India',
    type: 'Tanker',
    status: 'Underway',
    destination: 'Paradip, India',
    eta: '13 May 2026',
    image: '/5.jpg',
    trajectory: [
      [10.000, 80.000],[13.000, 80.500],[16.000, 81.000],[18.000, 83.000],
      [19.500, 85.000],[20.260, 86.680],
    ],
  },
  {
    id: 9,
    name: 'Island Voyager',
    mmsi: '338567890',
    imoNumber: 'IMO 9012345',
    flag: 'USA',
    type: 'Passenger',
    status: 'Underway',
    destination: 'Honolulu, Hawaii',
    eta: '14 May 2026',
    image: '/4.jpg',
    trajectory: [
      [0.000, -160.000],[4.000, -158.500],[8.000, -157.500],[12.000, -157.000],
      [16.000, -157.500],[19.000, -158.000],[21.310, -157.860],
    ],
  },
  {
    id: 10,
    name: 'Mediterranean Star',
    mmsi: '240678901',
    imoNumber: 'IMO 9123456',
    flag: 'Greece',
    type: 'Container',
    status: 'Underway',
    destination: 'Port Said, Egypt',
    eta: '13 May 2026',
    image: '/1.jpg',
    trajectory: [
      [37.500, 8.000],[37.000, 12.000],[36.000, 16.000],[34.500, 21.000],
      [32.500, 26.000],[31.260, 32.300],
    ],
  },
  {
    id: 11,
    name: 'Suez Express',
    mmsi: '212789012',
    imoNumber: 'IMO 9234568',
    flag: 'Cyprus',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Gulf of Aden, Djibouti',
    eta: '10 May 2026',
    image: '/2.jpg',
    trajectory: [
      [23.000, 37.500],[20.000, 38.500],[16.000, 41.000],[13.000, 43.000],
      [11.500, 43.500],
    ],
  },
  {
    id: 12,
    name: 'Gulf Pioneer',
    mmsi: '470890123',
    imoNumber: 'IMO 9345679',
    flag: 'UAE',
    type: 'Tanker',
    status: 'Underway',
    destination: 'Salalah, Oman',
    eta: '12 May 2026',
    image: '/3.jpg',
    trajectory: [
      [25.500, 55.500],[25.000, 57.000],[24.500, 58.000],[22.000, 60.000],
      [19.000, 58.500],[17.500, 55.500],[17.000, 54.100],
    ],
  },
  {
    id: 13,
    name: 'Dragon Merchant',
    mmsi: '412901234',
    imoNumber: 'IMO 9456780',
    flag: 'China',
    type: 'Container',
    status: 'Underway',
    destination: 'Singapore',
    eta: '11 May 2026',
    image: '/4.jpg',
    trajectory: [
      [16.000, 113.000],[12.000, 110.000],[8.000, 108.000],[4.000, 106.000],
      [1.300, 103.800],
    ],
  },
  {
    id: 14,
    name: 'Baltic Star',
    mmsi: '230012345',
    imoNumber: 'IMO 9567891',
    flag: 'Finland',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Copenhagen, Denmark',
    eta: '9 May 2026',
    image: '/5.jpg',
    trajectory: [
      [57.000, 20.000],[56.500, 18.000],[56.000, 15.500],[55.500, 13.000],
      [55.700, 12.600],
    ],
  },
  {
    id: 15,
    name: 'Channel Hawk',
    mmsi: '232123456',
    imoNumber: 'IMO 9678902',
    flag: 'United Kingdom',
    type: 'Container',
    status: 'Underway',
    destination: 'Rotterdam, Netherlands',
    eta: '10 May 2026',
    image: '/1.jpg',
    trajectory: [
      [50.000, -3.000],[50.500, 0.000],[51.000, 2.000],[51.500, 3.500],
      [51.900, 4.500],
    ],
  },
  {
    id: 16,
    name: 'Gulf Mariner',
    mmsi: '308234567',
    imoNumber: 'IMO 9789013',
    flag: 'Bahamas',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Miami, USA',
    eta: '11 May 2026',
    image: '/2.jpg',
    trajectory: [
      [24.000, -90.000],[24.000, -85.000],[24.000, -82.000],[24.500, -80.500],
      [25.770, -80.190],
    ],
  },
  {
    id: 17,
    name: 'West Africa Carrier',
    mmsi: '352345678',
    imoNumber: 'IMO 9890124',
    flag: 'Panama',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Casablanca, Morocco',
    eta: '19 May 2026',
    image: '/3.jpg',
    trajectory: [
      [4.000, 2.000],[5.000, -0.500],[6.500, -5.000],[8.000, -13.000],
      [11.000, -17.500],[14.000, -17.500],[18.000, -18.000],[23.000, -17.000],
      [28.000, -15.000],[31.000, -11.000],[33.600, -7.600],
    ],
  },
  {
    id: 18,
    name: 'Nippon Star',
    mmsi: '431456789',
    imoNumber: 'IMO 9901235',
    flag: 'Japan',
    type: 'Container',
    status: 'Underway',
    destination: 'Kaohsiung, Taiwan',
    eta: '13 May 2026',
    image: '/4.jpg',
    trajectory: [
      [36.000, 141.000],[33.000, 138.000],[30.000, 135.000],[27.000, 132.000],
      [24.500, 122.000],[22.600, 120.300],
    ],
  },
  {
    id: 19,
    name: 'Malacca Trader',
    mmsi: '533567890',
    imoNumber: 'IMO 9012346',
    flag: 'Malaysia',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Chennai, India',
    eta: '15 May 2026',
    image: '/5.jpg',
    trajectory: [
      [6.000, 100.500],[7.000, 98.000],[6.000, 96.000],[5.000, 95.000],
      [3.000, 94.000],[0.000, 90.000],[5.000, 82.000],[13.080, 80.280],
    ],
  },
  {
    id: 20,
    name: 'Black Sea Voyager',
    mmsi: '271678901',
    imoNumber: 'IMO 9123457',
    flag: 'Turkey',
    type: 'Tanker',
    status: 'Underway',
    destination: 'Novorossiysk, Russia',
    eta: '9 May 2026',
    image: '/1.jpg',
    trajectory: [
      [43.000, 32.000],[43.500, 35.000],[44.000, 37.000],[44.720, 37.770],
    ],
  },
  {
    id: 21,
    name: 'Arabian Drifter',
    mmsi: '538789012',
    imoNumber: 'IMO 9234569',
    flag: 'Marshall Islands',
    type: 'Tanker',
    status: 'Underway',
    destination: 'Muscat, Oman',
    eta: '14 May 2026',
    image: '/2.jpg',
    trajectory: [
      [14.000, 65.000],[17.000, 66.000],[20.000, 65.000],[22.000, 63.000],
      [23.580, 58.400],
    ],
  },
  {
    id: 22,
    name: 'Nordic Viking',
    mmsi: '257890123',
    imoNumber: 'IMO 9345670',
    flag: 'Norway',
    type: 'Research',
    status: 'Underway',
    destination: 'Tromsø, Norway',
    eta: '12 May 2026',
    image: '/3.jpg',
    trajectory: [
      [64.000, 3.000],[66.000, 8.000],[68.000, 12.000],[69.500, 16.000],
      [69.700, 18.900],
    ],
  },
  {
    id: 23,
    name: 'East Africa Voyager',
    mmsi: '677901234',
    imoNumber: 'IMO 9456781',
    flag: 'Tanzania',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Mombasa, Kenya',
    eta: '11 May 2026',
    image: '/4.jpg',
    trajectory: [
      [-5.000, 47.000],[-4.500, 44.000],[-4.200, 41.500],[-4.050, 39.660],
    ],
  },
  {
    id: 24,
    name: 'Coral Sea Navigator',
    mmsi: '503012456',
    imoNumber: 'IMO 9567892',
    flag: 'Australia',
    type: 'Cruise',
    status: 'Underway',
    destination: 'Nouméa, New Caledonia',
    eta: '12 May 2026',
    image: '/5.jpg',
    trajectory: [
      [-15.000, 158.000],[-18.000, 162.000],[-20.000, 164.500],[-22.300, 166.500],
    ],
  },
  {
    id: 25,
    name: 'Cape Voyager',
    mmsi: '601123567',
    imoNumber: 'IMO 9678903',
    flag: 'South Africa',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Port Elizabeth, South Africa',
    eta: '11 May 2026',
    image: '/1.jpg',
    trajectory: [
      [-34.000, 15.000],[-34.500, 19.000],[-34.200, 22.000],[-34.000, 25.000],
      [-33.920, 25.570],
    ],
  },
  {
    id: 26,
    name: 'Trans-Pacific Titan',
    mmsi: '563234678',
    imoNumber: 'IMO 9789014',
    flag: 'Singapore',
    type: 'Container',
    status: 'Underway',
    destination: 'Balboa, Panama',
    eta: '28 May 2026',
    image: '/2.jpg',
    trajectory: [
      [35.000, 140.000],[38.000, 150.000],[42.000, 165.000],[45.000, 180.000],
      [42.000, -170.000],[35.000, -155.000],[20.000, -140.000],[10.000, -120.000],
      [9.000, -79.500],
    ],
  },
  {
    id: 27,
    name: 'Cape Route Merchant',
    mmsi: '636345789',
    imoNumber: 'IMO 9890125',
    flag: 'Liberia',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Singapore',
    eta: '1 Jun 2026',
    image: '/3.jpg',
    trajectory: [
      [51.900, 4.500],[51.500, 3.000],[50.500, 0.000],[49.000, -3.000],
      [47.000, -6.000],[42.000, -10.000],[35.000, -12.000],[20.000, -18.000],
      [5.000, -10.000],[-10.000, 5.000],[-20.000, 10.000],[-34.000, 18.500],
      [-40.000, 30.000],[-38.000, 42.000],[-30.000, 55.000],[-15.000, 65.000],
      [0.000, 70.000],[5.000, 80.000],[3.000, 92.000],[1.300, 103.800],
    ],
  },
  {
    id: 28,
    name: 'Shanghai Express',
    mmsi: '413456890',
    imoNumber: 'IMO 9901236',
    flag: 'China',
    type: 'Container',
    status: 'Underway',
    destination: 'Los Angeles, USA',
    eta: '22 May 2026',
    image: '/4.jpg',
    trajectory: [
      [31.200, 121.500],[35.000, 130.000],[40.000, 145.000],[44.000, 160.000],
      [47.000, 175.000],[45.000, -175.000],[40.000, -160.000],[35.000, -140.000],
      [33.700, -118.200],
    ],
  },
  {
    id: 29,
    name: 'Atlantic Pioneer',
    mmsi: '538567901',
    imoNumber: 'IMO 9012347',
    flag: 'Marshall Islands',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Hamburg, Germany',
    eta: '18 May 2026',
    image: '/5.jpg',
    trajectory: [
      [40.700, -74.000],[43.000, -65.000],[47.000, -52.000],[50.000, -40.000],
      [52.000, -25.000],[50.000, -8.000],[49.000, -5.000],[50.000, 0.000],
      [51.200, 1.500],[52.500, 3.500],[53.000, 4.500],[54.000, 7.500],
      [53.900, 8.500],[53.500, 9.900],
    ],
  },
  {
    id: 30,
    name: 'Kangaroo Express',
    mmsi: '503678012',
    imoNumber: 'IMO 9123458',
    flag: 'Australia',
    type: 'Container',
    status: 'Underway',
    destination: 'Rotterdam, Netherlands',
    eta: '5 Jun 2026',
    image: '/1.jpg',
    trajectory: [
      [-33.870, 151.210],[-38.000, 140.000],[-40.000, 115.000],[-40.000, 90.000],
      [-40.000, 65.000],[-38.000, 42.000],[-34.000, 18.500],[-25.000, 10.000],
      [-10.000, 5.000],[0.000, -5.000],[10.000, -18.000],[20.000, -18.000],
      [30.000, -14.000],[36.000, -10.000],[40.000, -11.000],[44.000, -10.000],
      [48.000, -5.500],[49.500, -2.000],[51.000, 1.500],[51.900, 4.500],
    ],
  },
  {
    id: 31,
    name: 'Iberia Runner',
    mmsi: '248789123',
    imoNumber: 'IMO 9234570',
    flag: 'Malta',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Lisbon, Portugal',
    eta: '11 May 2026',
    image: '/2.jpg',
    trajectory: [
      [50.800, -1.100],[49.000, -3.000],[46.000, -6.000],[42.000, -10.000],
      [40.000, -10.500],[38.700, -9.500],[38.700, -9.100],
    ],
  },
  {
    id: 32,
    name: 'Adriatic Merchant',
    mmsi: '247890234',
    imoNumber: 'IMO 9345671',
    flag: 'Italy',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Piraeus, Greece',
    eta: '12 May 2026',
    image: '/3.jpg',
    trajectory: [
      [45.400, 12.300],[43.000, 14.000],[40.000, 16.000],[38.000, 18.500],
      [36.500, 20.000],[36.000, 22.000],[36.000, 23.500],[36.500, 23.800],
      [37.900, 23.700],
    ],
  },
  {
    id: 33,
    name: 'Aegean Express',
    mmsi: '237901345',
    imoNumber: 'IMO 9456782',
    flag: 'Greece',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Alexandria, Egypt',
    eta: '12 May 2026',
    image: '/4.jpg',
    trajectory: [
      [41.000, 28.000],[40.500, 27.000],[39.500, 26.500],[37.500, 26.000],
      [35.200, 27.000],[33.500, 28.500],[31.200, 29.900],
    ],
  },
  {
    id: 34,
    name: 'Canary Runner',
    mmsi: '224012456',
    imoNumber: 'IMO 9567893',
    flag: 'Spain',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Las Palmas, Spain',
    eta: '9 May 2026',
    image: '/5.jpg',
    trajectory: [
      [33.600, -7.600],[31.000, -11.000],[29.000, -13.000],[28.100, -15.400],
    ],
  },
  {
    id: 35,
    name: 'Caribbean Hopper',
    mmsi: '314123567',
    imoNumber: 'IMO 9678904',
    flag: 'Barbados',
    type: 'Passenger',
    status: 'Underway',
    destination: 'Port of Spain, Trinidad',
    eta: '10 May 2026',
    image: '/1.jpg',
    trajectory: [
      [18.500, -66.000],[17.000, -63.000],[15.500, -61.500],[13.000, -61.000],
      [10.700, -61.500],
    ],
  },
  {
    id: 36,
    name: 'Gulf of Thailand Star',
    mmsi: '564234678',
    imoNumber: 'IMO 9789015',
    flag: 'Singapore',
    type: 'Container',
    status: 'Underway',
    destination: 'Singapore',
    eta: '11 May 2026',
    image: '/2.jpg',
    trajectory: [
      [13.000, 101.000],[10.000, 102.500],[6.500, 104.000],[3.500, 105.000],
      [1.300, 103.800],
    ],
  },
  {
    id: 37,
    name: 'East Coast Runner',
    mmsi: '303345789',
    imoNumber: 'IMO 9890126',
    flag: 'USA',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Miami, USA',
    eta: '11 May 2026',
    image: '/3.jpg',
    trajectory: [
      [40.700, -74.000],[39.000, -74.500],[36.000, -75.500],[32.500, -79.500],
      [30.000, -81.000],[25.800, -80.200],
    ],
  },
  {
    id: 38,
    name: 'Korea Strait Express',
    mmsi: '440456890',
    imoNumber: 'IMO 9901237',
    flag: 'South Korea',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Fukuoka, Japan',
    eta: '8 May 2026',
    image: '/4.jpg',
    trajectory: [
      [35.100, 129.000],[34.500, 130.000],[33.600, 130.400],
    ],
  },
  {
    id: 39,
    name: 'Thames Sprinter',
    mmsi: '235567901',
    imoNumber: 'IMO 9012348',
    flag: 'United Kingdom',
    type: 'Container',
    status: 'Underway',
    destination: 'Antwerp, Belgium',
    eta: '8 May 2026',
    image: '/5.jpg',
    trajectory: [
      [51.500, 0.500],[51.300, 1.500],[51.200, 2.500],[51.200, 4.200],
    ],
  },
  {
    id: 40,
    name: 'Helsinki Ferry',
    mmsi: '230678012',
    imoNumber: 'IMO 9123459',
    flag: 'Finland',
    type: 'Passenger',
    status: 'Underway',
    destination: 'Tallinn, Estonia',
    eta: '8 May 2026',
    image: '/1.jpg',
    trajectory: [
      [60.200, 25.000],[60.000, 24.800],[59.700, 24.700],[59.400, 24.700],
    ],
  },
  {
    id: 41,
    name: 'Fjord Hopper',
    mmsi: '257789123',
    imoNumber: 'IMO 9234571',
    flag: 'Norway',
    type: 'Passenger',
    status: 'Underway',
    destination: 'Stavanger, Norway',
    eta: '8 May 2026',
    image: '/2.jpg',
    trajectory: [
      [60.400, 5.300],[59.800, 5.400],[59.200, 5.500],[58.970, 5.730],
    ],
  },
  {
    id: 42,
    name: 'Med Sprinter',
    mmsi: '225890234',
    imoNumber: 'IMO 9345672',
    flag: 'Spain',
    type: 'Passenger',
    status: 'Underway',
    destination: 'Palma de Mallorca, Spain',
    eta: '9 May 2026',
    image: '/3.jpg',
    trajectory: [
      [36.700, -4.400],[37.500, 0.000],[38.500, 1.500],[39.600, 2.600],
    ],
  },
  {
    id: 43,
    name: 'Irish Sea Courier',
    mmsi: '250901345',
    imoNumber: 'IMO 9456783',
    flag: 'Ireland',
    type: 'Container',
    status: 'Underway',
    destination: 'Dublin, Ireland',
    eta: '8 May 2026',
    image: '/4.jpg',
    trajectory: [
      [53.400, -3.000],[53.500, -4.500],[53.400, -6.000],[53.300, -6.200],
    ],
  },
  {
    id: 44,
    name: 'Baltic Connector',
    mmsi: '261012456',
    imoNumber: 'IMO 9567894',
    flag: 'Poland',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Stockholm, Sweden',
    eta: '10 May 2026',
    image: '/5.jpg',
    trajectory: [
      [54.400, 18.600],[55.500, 17.000],[56.500, 16.500],[57.500, 17.000],
      [58.500, 17.500],[59.300, 18.100],
    ],
  },
  {
    id: 45,
    name: 'Gibraltar Shuttle',
    mmsi: '224123567',
    imoNumber: 'IMO 9678905',
    flag: 'Spain',
    type: 'Passenger',
    status: 'Underway',
    destination: 'Tangier, Morocco',
    eta: '8 May 2026',
    image: '/1.jpg',
    trajectory: [
      [36.100, -5.400],[35.900, -5.600],[35.800, -5.750],
    ],
  },
  {
    id: 46,
    name: 'Dover Hawk',
    mmsi: '232456781',
    imoNumber: 'IMO 9678910',
    flag: 'United Kingdom',
    type: 'Cargo',
    status: 'Underway',
    destination: 'Rotterdam, Netherlands',
    eta: '12 May 2026',
    image: '/2.jpg',
    trajectory: [
      [50.400, -0.500],[50.600, 0.200],[50.800, 0.900],[51.000, 1.600],
      [51.200, 2.300],[51.500, 3.200],[51.900, 4.500],
    ],
  },
  {
    id: 47,
    name: 'Biscay Star',
    mmsi: '244567892',
    imoNumber: 'IMO 9678911',
    flag: 'Netherlands',
    type: 'Tanker',
    status: 'Underway',
    destination: 'Le Havre, France',
    eta: '12 May 2026',
    image: '/3.jpg',
    trajectory: [
      [51.500, 3.200],[51.300, 2.400],[51.100, 1.600],[50.900, 0.800],
      [50.700, 0.100],[50.400, -0.700],[49.900, -1.500],[49.490, 0.107],
    ],
  },
  {
    id: 48,
    name: 'La Manche Cross',
    mmsi: '228678903',
    imoNumber: 'IMO 9678912',
    flag: 'France',
    type: 'Container',
    status: 'Underway',
    destination: 'Antwerp, Belgium',
    eta: '12 May 2026',
    image: '/4.jpg',
    trajectory: [
      [50.200, 2.200],[50.450, 1.600],[50.700, 1.100],[51.000, 0.700],
      [51.200, 0.200],[51.200, 4.200],
    ],
  },
];

ships.forEach(s => { s.trajectory = interpolateTrajectory(s.trajectory); });

const hardcodedIds = new Set(ships.map(s => s.id));

const MapClickHandler = ({ onMouseMove, onDeselect }) => {
  useMapEvents({
    mousemove: (e) => onMouseMove(e.latlng),
    click: () => onDeselect(),
  });
  return null;
};

const MapFlyController = ({ positions }) => {
  const map = useMap();
  useEffect(() => {
    if (positions && positions.length >= 2) {
      map.fitBounds(positions, { padding: [80, 80], maxZoom: 8 });
    }
  }, [positions, map]);
  return null;
};

const createCPAIcon = () => L.divIcon({
  html: '<div class="cpa-marker"></div>',
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const SmallMap = () => {
  const navigate = useNavigate();
  const [selectedShipIds, setSelectedShipIds] = useState(new Set());
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [clickedCoords, setClickedCoords] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [trajectoryOverrides, setTrajectoryOverrides] = useState({});
  const [dismissedAlerts, setDismissedAlerts] = useState(new Set());
  const [flyToPositions, setFlyToPositions] = useState(null);
  const [decisionLog, setDecisionLog] = useState([]);
  const [logOpen, setLogOpen] = useState(false);
  const [shipRequests, setShipRequests] = useState(() => {
    try { return JSON.parse(localStorage.getItem('shipRequests')) || SEED_REQUESTS; }
    catch { return SEED_REQUESTS; }
  });
  const [activeRequest, setActiveRequest] = useState(null);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [newRequest, setNewRequest] = useState({ type: 'add', shipName: '', notes: '' });
  const logRef = useRef(null);
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const cabinetRef = useRef(null);
  const bellRef = useRef(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (cabinetRef.current && !cabinetRef.current.contains(e.target)) {
        setCabinetOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
      if (logRef.current && !logRef.current.contains(e.target)) {
        setLogOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const [extraShips, setExtraShips] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const allShipsRef = useRef(ships);

  const [posIndices, setPosIndices] = useState(
    () => ships.reduce((acc, ship) => ({ ...acc, [ship.id]: 0 }), {})
  );

  useEffect(() => {
    allShipsRef.current = [...ships, ...extraShips].map(s =>
      trajectoryOverrides[s.id] ? { ...s, trajectory: trajectoryOverrides[s.id] } : s
    );
  }, [extraShips, trajectoryOverrides]);

  useEffect(() => {
    const fetchExtra = () => {
      fetch('http://localhost:5000/ships')
        .then(res => res.json())
        .then(data => {
          const extras = data
            .filter(s => !hardcodedIds.has(Number(s.id)))
            .map((s, i) => ({
              id: s.id,
              name: s.name,
              mmsi: s.mmsi || 'N/A',
              imoNumber: s.imoNumber || 'N/A',
              flag: s.flag || 'Unknown',
              type: s.type || 'Unknown',
              status: s.status || 'Unknown',
              destination: s.destination || 'Unknown',
              eta: s.eta || 'N/A',
              image: '/1.jpg',
              trajectory: s.trajectory && s.trajectory.length > 1
                ? interpolateTrajectory(s.trajectory)
                : DEFAULT_TRAJECTORIES[i % DEFAULT_TRAJECTORIES.length],
            }));
          setExtraShips(extras);
          if (extras.length > 0) {
            setPosIndices(prev => ({
              ...prev,
              ...extras.reduce((acc, s) => ({ ...acc, [s.id]: 0 }), {}),
            }));
          }
        })
        .catch(() => {});
    };
    fetchExtra();
    const poll = setInterval(fetchExtra, 15000);
    return () => clearInterval(poll);
  }, []);

  useEffect(() => {
    localStorage.setItem('shipRequests', JSON.stringify(shipRequests));
  }, [shipRequests]);

  useEffect(() => {
    pausedRef.current = bellOpen || selectedShipIds.size >= 2 || !!activeRequest;
  }, [bellOpen, selectedShipIds, activeRequest]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (pausedRef.current) return;
      setPosIndices(prev => {
        const next = { ...prev };
        allShipsRef.current.forEach(ship => {
          const idx = prev[ship.id] ?? 0;
          const nextIdx = idx + 1;
          next[ship.id] = nextIdx >= ship.trajectory.length ? 0 : nextIdx;
        });
        return next;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setAlerts(detectCollisions(allShipsRef.current, posIndices));
  }, [posIndices]);

  const allShips = [...ships, ...extraShips].map(s =>
    trajectoryOverrides[s.id] ? { ...s, trajectory: trajectoryOverrides[s.id] } : s
  );
  const filteredShips = allShips
    .filter(s => selectedType === 'All' || s.type === selectedType)
    .filter(s => !searchQuery.trim() || s.name.toLowerCase().includes(searchQuery.toLowerCase()));

  const userZone = VTS_ZONES.find(z => z.id === user.zone) || null;
  const visibleAlerts = !userZone ? [] : alerts
    .filter(a => !dismissedAlerts.has(a.id))
    .filter(a => {
      const sA = allShips.find(s => s.id === a.shipA.id);
      const sB = allShips.find(s => s.id === a.shipB.id);
      const pA = sA?.trajectory[posIndices[sA.id] ?? 0];
      const pB = sB?.trajectory[posIndices[sB.id] ?? 0];
      return isShipInZone(pA, userZone) || isShipInZone(pB, userZone);
    });
  const activeAlert = visibleAlerts.find(
    a => selectedShipIds.has(a.shipA.id) && selectedShipIds.has(a.shipB.id)
  );

  const isAdmin = user.access === 'Full';
  const pendingRequests = shipRequests.filter(r => r.status === 'pending');
  const myRequests = userZone ? shipRequests.filter(r => r.submittedBy === user.username) : [];

  const getProposedRoute = (givewayName) => {
    const ship = allShips.find(s => s.name === givewayName);
    if (!ship) return null;
    const idx = posIndices[ship.id] ?? 0;
    const pos = ship.trajectory[idx];
    const next = ship.trajectory[Math.min(idx + 1, ship.trajectory.length - 1)];
    if (!pos || !next) return null;
    const bearing = calculateBearing(pos, next);
    const dist = haversineKm(pos, next);
    const devPt = destinationPoint(pos, (bearing + 30) % 360, dist);
    const rejoin = ship.trajectory[Math.min(idx + 2, ship.trajectory.length - 1)];
    return [pos, devPt, rejoin];
  };

  const getCPAPoint = (alert) => {
    const shipA = allShips.find(s => s.id === alert.shipA.id);
    const shipB = allShips.find(s => s.id === alert.shipB.id);
    if (!shipA || !shipB) return null;
    const idxA = posIndices[shipA.id] ?? 0;
    const idxB = posIndices[shipB.id] ?? 0;
    const posA = shipA.trajectory[idxA];
    const posB = shipB.trajectory[idxB];
    const nextA = shipA.trajectory[Math.min(idxA + 1, shipA.trajectory.length - 1)];
    const nextB = shipB.trajectory[Math.min(idxB + 1, shipB.trajectory.length - 1)];
    if (!posA || !posB) return null;
    const avgLat = (posA[0] + posB[0]) / 2;
    const kpLat = 111.32, kpLon = 111.32 * Math.cos((avgLat * Math.PI) / 180);
    const dpx = (posA[0] - posB[0]) * kpLat, dpy = (posA[1] - posB[1]) * kpLon;
    const dvx = (nextA[0] - posA[0]) * kpLat - (nextB[0] - posB[0]) * kpLat;
    const dvy = (nextA[1] - posA[1]) * kpLon - (nextB[1] - posB[1]) * kpLon;
    const dvdv = dvx ** 2 + dvy ** 2;
    const tcpa = dvdv < 1e-10 ? 0 : Math.max(0, -(dpx * dvx + dpy * dvy) / dvdv);
    const latA = posA[0] + (nextA[0] - posA[0]) * tcpa;
    const lonA = posA[1] + (nextA[1] - posA[1]) * tcpa;
    const latB = posB[0] + (nextB[0] - posB[0]) * tcpa;
    const lonB = posB[1] + (nextB[1] - posB[1]) * tcpa;
    return [(latA + latB) / 2, (lonA + lonB) / 2];
  };

  const handleApply = (alert) => {
    const ship = allShips.find(s => s.name === alert.givewayName);
    if (!ship) return;
    const idx = posIndices[ship.id] ?? 0;
    const traj = ship.trajectory;
    const pos = traj[idx];
    const next = traj[Math.min(idx + 1, traj.length - 1)];
    const bearing = calculateBearing(pos, next);
    const dist = haversineKm(pos, next);
    const devPt = destinationPoint(pos, (bearing + 30) % 360, dist);

    // Use Dijkstra's to route from deviation point back to destination
    const destPos = traj[traj.length - 1];
    const fromKey = findNearestKey(devPt);
    const destKey = ship.destinationKey || findNearestKey(destPos);
    const reroutedSegment = buildRoute(fromKey, destKey);

    const newTraj = [
      ...traj.slice(0, idx + 1),
      ...interpolateTrajectory(reroutedSegment),
    ];

    setTrajectoryOverrides(prev => ({ ...prev, [ship.id]: newTraj }));
    setDismissedAlerts(prev => new Set([...prev, alert.id]));
    setSelectedShipIds(new Set());
    setDecisionLog(prev => [{
      id: Date.now(),
      type: 'applied',
      ships: `${alert.shipA.name} ↔ ${alert.shipB.name}`,
      action: `VHF instruction issued — ${alert.givewayName} rerouted via AI pathfinding`,
      risk: alert.risk,
      cpaKm: alert.cpaKm,
      time: new Date().toLocaleTimeString(),
    }, ...prev]);
  };

  const handleDismiss = (alertId) => {
    const alert = visibleAlerts.find(a => a.id === alertId);
    setDismissedAlerts(prev => new Set([...prev, alertId]));
    setSelectedShipIds(new Set());
    if (alert) {
      setDecisionLog(prev => [{
        id: Date.now(),
        type: 'dismissed',
        ships: `${alert.shipA.name} ↔ ${alert.shipB.name}`,
        action: 'Stood down — no VHF action taken',
        risk: alert.risk,
        cpaKm: alert.cpaKm,
        time: new Date().toLocaleTimeString(),
      }, ...prev]);
    }
  };

  const handleApproveRequest = (req) => {
    setShipRequests(prev => prev.map(r => r.id === req.id ? { ...r, status: 'approved' } : r));
    setActiveRequest(null);
    setDecisionLog(prev => [{
      id: Date.now(), type: 'applied',
      ships: req.shipName,
      action: `Ship registry ${req.type} request approved`,
      risk: 'info', cpaKm: '—',
      time: new Date().toLocaleTimeString(),
    }, ...prev]);
  };

  const handleDeclineRequest = (req) => {
    setShipRequests(prev => prev.map(r => r.id === req.id ? { ...r, status: 'declined' } : r));
    setActiveRequest(null);
    setDecisionLog(prev => [{
      id: Date.now(), type: 'dismissed',
      ships: req.shipName,
      action: `Ship registry ${req.type} request declined`,
      risk: 'info', cpaKm: '—',
      time: new Date().toLocaleTimeString(),
    }, ...prev]);
  };

  const handleSubmitRequest = (e) => {
    e.preventDefault();
    const req = {
      id: `sr${Date.now()}`,
      type: newRequest.type,
      shipName: newRequest.shipName,
      notes: newRequest.notes,
      mmsi: '—', imoNumber: '—', flag: '—', shipType: '—',
      submittedBy: user.username,
      time: new Date().toLocaleTimeString(),
      status: 'pending',
    };
    setShipRequests(prev => [...prev, req]);
    setNewRequest({ type: 'add', shipName: '', notes: '' });
    setShowRequestForm(false);
  };

  return (
    <div className="main-page">
      <img src="/Blue.png" alt="Ship Logo" className="ship-image" />
      <h1 className="main-title">
        <span className="title-marine">MARINE</span><span className="title-aware">AWARE</span>
        <div className="title-divider" />
        <div className="title-subtitle">AI-Powered Maritime Surveillance</div>
      </h1>
      <button onClick={() => navigate('/library')} className="btn">
        Vessel Registry
      </button>

      <div className="log-wrapper" ref={logRef}>
        <div className="log-btn" onClick={() => setLogOpen(o => !o)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
          </svg>
          {decisionLog.length > 0 && (
            <span className="log-count">{decisionLog.length}</span>
          )}
        </div>
        {logOpen && (
          <div className="log-dropdown">
            <div className="log-dropdown-title">Decision Log</div>
            {decisionLog.length === 0 ? (
              <div className="bell-empty">No decisions recorded yet</div>
            ) : (
              <div className="log-list">
                {decisionLog.map(entry => (
                  <div key={entry.id} className={`log-entry log-${entry.type}`}>
                    <div className="log-entry-header">
                      <span className={`risk-badge risk-${entry.risk}`}>{entry.risk.toUpperCase()}</span>
                      <span className="log-entry-type">
                        {entry.risk === 'info'
                          ? (entry.type === 'applied' ? '✓ Approved' : '✕ Declined')
                          : (entry.type === 'applied' ? '✓ VHF Issued' : '✕ Stood Down')}
                      </span>
                      <span className="log-entry-time">{entry.time}</span>
                    </div>
                    <div className="log-entry-ships">{entry.ships}</div>
                    <div className="log-entry-action">{entry.action}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bell-wrapper" ref={bellRef}>
        <div className="bell-btn" onClick={() => setBellOpen(o => !o)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          {(visibleAlerts.length + (isAdmin ? pendingRequests.length : 0)) > 0 && (
            <span className="bell-badge">{visibleAlerts.length + (isAdmin ? pendingRequests.length : 0)}</span>
          )}
        </div>
        {bellOpen && (
          <div className="bell-dropdown">
            {/* VTS operator: collision alerts + my submissions */}
            {!isAdmin && (<>
              <div className="bell-dropdown-title">
                VTS Alerts {visibleAlerts.length > 0 && `(${visibleAlerts.length})`}
              </div>
              {visibleAlerts.length === 0 ? (
                <div className="bell-empty">No collision risks detected</div>
              ) : (
                <div className="bell-alerts-list">
                  {visibleAlerts.map(alert => (
                    <div
                      key={alert.id}
                      className={`bell-alert risk-${alert.risk}`}
                      onClick={() => {
                        setSelectedShipIds(new Set([alert.shipA.id, alert.shipB.id]));
                        setBellOpen(false);
                        const sA = allShips.find(s => s.id === alert.shipA.id);
                        const sB = allShips.find(s => s.id === alert.shipB.id);
                        if (sA && sB) {
                          setFlyToPositions([
                            sA.trajectory[posIndices[sA.id] ?? 0],
                            sB.trajectory[posIndices[sB.id] ?? 0],
                          ]);
                        }
                      }}
                    >
                      <div className="bell-alert-header">
                        <span className={`risk-badge risk-${alert.risk}`}>{alert.risk.toUpperCase()}</span>
                        <span className="bell-alert-ships">{alert.shipA.name} ↔ {alert.shipB.name}</span>
                      </div>
                      <div className="bell-alert-info">CPA: <b>{alert.cpaKm} km</b> · ETA: ~{alert.tcpaMin} min</div>
                      <div className="bell-alert-rec">▶ {alert.givewayName}: alter course 30° starboard</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="bell-section-divider">My Submissions</div>
              {myRequests.length === 0 ? (
                <div className="bell-empty">No submissions yet</div>
              ) : (
                <div className="bell-alerts-list">
                  {myRequests.map(req => (
                    <div key={req.id} className="bell-ship-notif">
                      <div className="bell-ship-notif-header">
                        <span className={`notif-type-badge notif-${req.type}`}>{req.type.toUpperCase()}</span>
                        <span className="bell-ship-notif-name">{req.shipName}</span>
                        <span className={`req-status-badge req-${req.status}`}>{req.status}</span>
                      </div>
                      <div className="bell-ship-notif-meta">Submitted · {req.time}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="bell-section-divider" />
              {!showRequestForm ? (
                <button className="req-submit-btn" onClick={() => setShowRequestForm(true)}>+ New Request</button>
              ) : (
                <form className="req-form" onSubmit={handleSubmitRequest}>
                  <select value={newRequest.type} onChange={e => setNewRequest(p => ({ ...p, type: e.target.value }))}>
                    <option value="add">Add Ship</option>
                    <option value="edit">Edit Ship Info</option>
                    <option value="delete">Delete Ship</option>
                  </select>
                  <input
                    placeholder="Ship name"
                    value={newRequest.shipName}
                    onChange={e => setNewRequest(p => ({ ...p, shipName: e.target.value }))}
                    required
                  />
                  <input
                    placeholder="Notes (optional)"
                    value={newRequest.notes}
                    onChange={e => setNewRequest(p => ({ ...p, notes: e.target.value }))}
                  />
                  <div className="req-form-actions">
                    <button type="submit" className="notif-approve">Submit</button>
                    <button type="button" className="notif-decline" onClick={() => setShowRequestForm(false)}>Cancel</button>
                  </div>
                </form>
              )}
            </>)}

            {/* Admin: pending ship requests from VTS operators */}
            {isAdmin && (<>
              <div className="bell-dropdown-title">
                Ship Requests {pendingRequests.length > 0 && `(${pendingRequests.length})`}
              </div>
              {pendingRequests.length === 0 ? (
                <div className="bell-empty">No pending requests</div>
              ) : (
                <div className="bell-alerts-list">
                  {pendingRequests.map(req => (
                    <div
                      key={req.id}
                      className="bell-ship-notif"
                      onClick={() => { setActiveRequest(req); setBellOpen(false); }}
                    >
                      <div className="bell-ship-notif-header">
                        <span className={`notif-type-badge notif-${req.type}`}>{req.type.toUpperCase()}</span>
                        <span className="bell-ship-notif-name">{req.shipName}</span>
                      </div>
                      <div className="bell-ship-notif-meta">{req.submittedBy} · {req.time}</div>
                    </div>
                  ))}
                </div>
              )}
            </>)}
          </div>
        )}
      </div>

      <div className="cabinet-wrapper" ref={cabinetRef}>
        <div className="cabinet-avatar" onClick={() => setCabinetOpen(o => !o)}>
          {(user.username || 'A')[0].toUpperCase()}
        </div>
        {cabinetOpen && (
          <div className="cabinet-dropdown">
            <div className="cabinet-header">
              <div className="cabinet-avatar-large">
                {(user.username || 'A')[0].toUpperCase()}
              </div>
              <div>
                <div className="cabinet-username">{user.username || 'Unknown'}</div>
                <div className="cabinet-role">{user.role || ''}</div>
              </div>
            </div>
            <div className="cabinet-divider" />
            {user.port && (
              <div className="cabinet-info">
                <span className="cabinet-label">Zone</span>
                <span>{user.port}</span>
              </div>
            )}
            <div className="cabinet-info">
              <span className="cabinet-label">Access</span>
              <span>{user.access || '—'}</span>
            </div>
            <div className="cabinet-divider" />
            <button
              className="cabinet-logout"
              onClick={() => { localStorage.removeItem('auth'); localStorage.removeItem('user'); navigate('/'); }}
            >
              Logout
            </button>
          </div>
        )}
      </div>

      <div className="map-type-tabs">
        {['All', 'Cargo', 'Tanker', 'Container', 'Cruise', 'Passenger', 'Fishing', 'Research'].map(type => (
          <button
            key={type}
            className={`map-type-tab ${selectedType === type ? 'active' : ''}`}
            onClick={() => setSelectedType(type)}
          >
            {type}
          </button>
        ))}
      </div>

      <div className="search-bar-wrapper">
        <input
          className="search-bar"
          type="text"
          placeholder="Search ship by name..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button className="search-clear" onClick={() => setSearchQuery('')}>✕</button>
        )}
      </div>

      <div className="map-container">
        <h2>MarineAware Map</h2>
        <MapContainer
          style={{ height: '100%', width: '100%', background: '#aad3df' }}
          center={[20.000, 10.000]}
          zoom={3}
          minZoom={0}
          scrollWheelZoom={true}
          maxBounds={[[-90, -180], [90, 180]]}
          maxBoundsViscosity={1.0}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            noWrap={true}
          />
          <MapClickHandler onMouseMove={setClickedCoords} onDeselect={() => setSelectedShipIds(new Set())} />
          <MapFlyController positions={flyToPositions} />
          {userZone && VTS_ZONES.map(zone => {
            const isUserZone = userZone?.id === zone.id;
            return (
              <Polygon
                key={zone.id}
                positions={zone.polygon}
                pathOptions={{
                  color: zone.color,
                  fillColor: zone.color,
                  fillOpacity: isUserZone ? 0.08 : 0.04,
                  weight: isUserZone ? 2 : 1,
                  dashArray: isUserZone ? null : '6, 4',
                }}
              >
                <Tooltip permanent direction="center" className="zone-label" offset={[0, 0]}>
                  {zone.name}
                </Tooltip>
              </Polygon>
            );
          })}
          {activeAlert && (() => {
            const cpaPoint = getCPAPoint(activeAlert);
            return cpaPoint ? (
              <Marker position={cpaPoint} icon={createCPAIcon()}>
                <Popup>
                  <div style={{ fontFamily: 'sans-serif', fontSize: '12px' }}>
                    <strong>⚠ Closest Point of Approach</strong><br />
                    {activeAlert.shipA.name} ↔ {activeAlert.shipB.name}<br />
                    Distance: <b>{activeAlert.cpaKm} km</b><br />
                    ~{activeAlert.tcpaMin} min
                  </div>
                </Popup>
              </Marker>
            ) : null;
          })()}
          {activeAlert && (() => {
            const route = getProposedRoute(activeAlert.givewayName);
            return route ? (
              <Polyline
                positions={route}
                pathOptions={{ color: '#ff9800', weight: 3, dashArray: '10, 7' }}
              />
            ) : null;
          })()}
          {filteredShips.map((ship) => {
            const currentIdx = posIndices[ship.id] ?? 0;
            const currentPos = ship.trajectory[currentIdx];
            const nextPos = ship.trajectory[Math.min(currentIdx + 1, ship.trajectory.length - 1)];
            const bearing = calculateBearing(currentPos, nextPos);
            const color = SHIP_COLORS[ship.id % SHIP_COLORS.length];
            const isSelected = selectedShipIds.has(ship.id);
            const remainingTrajectory = ship.trajectory.slice(currentIdx);
            const destination = ship.trajectory[ship.trajectory.length - 1];

            return (
              <React.Fragment key={ship.id}>
                <Marker
                  position={currentPos}
                  icon={createShipIcon(color, bearing)}
                  eventHandlers={{
                    click: (e) => {
                      e.originalEvent.stopPropagation();
                      setSelectedShipIds(prev => {
                        const next = new Set(prev);
                        if (next.has(ship.id)) next.delete(ship.id);
                        else next.add(ship.id);
                        return next;
                      });
                    },
                  }}
                >
                  <Popup minWidth={200}>
                    <div style={{ fontFamily: 'sans-serif' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '14px', borderBottom: '2px solid #1a6fa8', marginBottom: '6px', paddingBottom: '4px' }}>
                        {ship.name}
                      </div>
                      <table style={{ fontSize: '12px', borderCollapse: 'collapse', width: '100%' }}>
                        <tbody>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>MMSI</td><td><b>{ship.mmsi}</b></td></tr>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>IMO</td><td>{ship.imoNumber}</td></tr>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>Flag</td><td>{ship.flag}</td></tr>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>Type</td><td>{ship.type}</td></tr>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>Status</td><td style={{ color: '#1a7a1a', fontWeight: 'bold' }}>{ship.status}</td></tr>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>Destination</td><td>{ship.destination}</td></tr>
                          <tr><td style={{ paddingRight: '8px', color: '#666' }}>ETA</td><td>{ship.eta}</td></tr>
                        </tbody>
                      </table>
                      <img
                        src={ship.image}
                        alt={ship.name}
                        style={{ width: '100%', borderRadius: '8px', marginTop: '8px' }}
                      />
                    </div>
                  </Popup>
                </Marker>

                {isSelected && remainingTrajectory.length > 1 && (
                  <Polyline
                    positions={remainingTrajectory}
                    pathOptions={{ color: 'blue', weight: 2, dashArray: '6, 6' }}
                  />
                )}

                {isSelected && (
                  <CircleMarker
                    center={destination}
                    radius={8}
                    pathOptions={{ color: '#1a7a1a', fillColor: '#2ecc40', fillOpacity: 0.9 }}
                  >
                    <Popup>
                      <strong>Destination</strong><br />{ship.destination}
                    </Popup>
                  </CircleMarker>
                )}
              </React.Fragment>
            );
          })}
        </MapContainer>
        {activeAlert && (
          <div className="approval-panel">
            <div className={`approval-risk risk-${activeAlert.risk}`}>
              {activeAlert.risk.toUpperCase()} RISK
            </div>
            <div className="approval-ships">
              {activeAlert.shipA.name} ↔ {activeAlert.shipB.name}
            </div>
            <div className="approval-info">
              CPA: <b>{activeAlert.cpaKm} km</b> · ~{activeAlert.tcpaMin} min to intercept
            </div>
            <div className="approval-rec">
              AI: <b>{activeAlert.givewayName}</b> — alter course 30° to starboard
            </div>
            <div className="approval-actions">
              <button className="approval-apply" onClick={() => handleApply(activeAlert)}>
                ✓ Issue VHF Instruction
              </button>
              <button className="approval-dismiss" onClick={() => handleDismiss(activeAlert.id)}>
                ✕ Stand Down
              </button>
            </div>
          </div>
        )}

        {activeRequest && (
          <div className="ship-notif-panel">
            <div className="ship-notif-panel-header">
              <span className={`notif-type-badge notif-${activeRequest.type}`}>{activeRequest.type.toUpperCase()}</span>
              <span className="ship-notif-panel-title">{activeRequest.shipName}</span>
              <button className="ship-notif-close" onClick={() => setActiveRequest(null)}>✖</button>
            </div>
            <div className="ship-notif-details">
              {activeRequest.type === 'add' && (<>
                <div className="ship-notif-row"><span>MMSI</span><span>{activeRequest.mmsi}</span></div>
                <div className="ship-notif-row"><span>IMO</span><span>{activeRequest.imoNumber}</span></div>
                <div className="ship-notif-row"><span>Flag</span><span>{activeRequest.flag}</span></div>
                <div className="ship-notif-row"><span>Type</span><span>{activeRequest.shipType}</span></div>
                <div className="ship-notif-row"><span>Call Sign</span><span>{activeRequest.callSign}</span></div>
                <div className="ship-notif-row"><span>Origin</span><span>{activeRequest.origin}</span></div>
                <div className="ship-notif-row"><span>Destination</span><span>{activeRequest.destination}</span></div>
                <div className="ship-notif-row"><span>ETA</span><span>{activeRequest.eta}</span></div>
                <div className="ship-notif-row"><span>Gross Tonnage</span><span>{activeRequest.grossTonnage} t</span></div>
              </>)}
              {activeRequest.type === 'edit' && (<>
                <div className="ship-notif-row"><span>MMSI</span><span>{activeRequest.mmsi}</span></div>
                <div className="ship-notif-row"><span>IMO</span><span>{activeRequest.imoNumber}</span></div>
                <div className="ship-notif-row"><span>Flag</span><span>{activeRequest.flag}</span></div>
                <div className="ship-notif-row"><span>Type</span><span>{activeRequest.shipType}</span></div>
                <div className="ship-notif-changes-title">Requested Changes</div>
                {activeRequest.changes?.map(c => (
                  <div key={c.field} className="ship-notif-change-row">
                    <span className="notif-change-field">{c.field}</span>
                    <span className="notif-change-from">{c.from}</span>
                    <span className="notif-change-arrow">→</span>
                    <span className="notif-change-to">{c.to}</span>
                  </div>
                ))}
                {activeRequest.notes && <div className="ship-notif-row"><span>Notes</span><span>{activeRequest.notes}</span></div>}
              </>)}
              {activeRequest.type === 'delete' && (<>
                <div className="ship-notif-row"><span>MMSI</span><span>{activeRequest.mmsi}</span></div>
                <div className="ship-notif-row"><span>IMO</span><span>{activeRequest.imoNumber}</span></div>
                <div className="ship-notif-row"><span>Flag</span><span>{activeRequest.flag}</span></div>
                <div className="ship-notif-row"><span>Type</span><span>{activeRequest.shipType}</span></div>
                {activeRequest.reason && <div className="ship-notif-row"><span>Reason</span><span>{activeRequest.reason}</span></div>}
                {activeRequest.notes && <div className="ship-notif-row"><span>Notes</span><span>{activeRequest.notes}</span></div>}
              </>)}
            </div>
            <div className="ship-notif-meta">Submitted by: <b>{activeRequest.submittedBy}</b> · {activeRequest.time}</div>
            <div className="ship-notif-actions">
              <button className="notif-approve" onClick={() => handleApproveRequest(activeRequest)}>✓ Approve</button>
              <button className="notif-decline" onClick={() => handleDeclineRequest(activeRequest)}>✕ Decline</button>
            </div>
          </div>
        )}

        {(bellOpen || selectedShipIds.size >= 2 || activeRequest) && (
          <div className="paused-indicator">⏸ SIMULATION PAUSED</div>
        )}
        {clickedCoords && (
          <div className="coordinates-box">
            Lat: {clickedCoords.lat.toFixed(4)}° | Lon: {clickedCoords.lng.toFixed(4)}°
          </div>
        )}
      </div>
    </div>
  );
};

export default SmallMap;

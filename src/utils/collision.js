export const haversineKm = ([lat1, lon1], [lat2, lon2]) => {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Returns CPA (km) and TCPA (steps) for two ships given current and next positions.
// Works in local Cartesian space (accurate for ships within ~500 km).
const computeCPATCPA = (posA, nextPosA, posB, nextPosB) => {
  const avgLat = (posA[0] + posB[0]) / 2;
  const kpLat = 111.32;
  const kpLon = 111.32 * Math.cos((avgLat * Math.PI) / 180);

  const ax = posA[0] * kpLat,  ay = posA[1] * kpLon;
  const bx = posB[0] * kpLat,  by = posB[1] * kpLon;
  const vax = (nextPosA[0] - posA[0]) * kpLat;
  const vay = (nextPosA[1] - posA[1]) * kpLon;
  const vbx = (nextPosB[0] - posB[0]) * kpLat;
  const vby = (nextPosB[1] - posB[1]) * kpLon;

  const dpx = ax - bx,  dpy = ay - by;
  const dvx = vax - vbx,  dvy = vay - vby;
  const dvdv = dvx ** 2 + dvy ** 2;

  const currentKm = Math.sqrt(dpx ** 2 + dpy ** 2);
  if (dvdv < 1e-10) return { tcpa: 0, cpaKm: currentKm, approaching: false };

  const tcpaRaw = -(dpx * dvx + dpy * dvy) / dvdv;
  if (tcpaRaw <= 0) return { tcpa: 0, cpaKm: currentKm, approaching: false };

  const cpaKm = Math.sqrt(
    (dpx + dvx * tcpaRaw) ** 2 + (dpy + dvy * tcpaRaw) ** 2
  );
  return { tcpa: tcpaRaw, cpaKm, approaching: true };
};

const getRisk = (cpaKm) => {
  if (cpaKm < 20)  return 'high';
  if (cpaKm < 50)  return 'medium';
  if (cpaKm < 100) return 'low';
  return null;
};

const getBearing = ([lat1, lon1], [lat2, lon2]) => {
  const toRad = d => d * Math.PI / 180;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
};

// COLREGS Rule 15 (crossing): vessel with other on its starboard gives way.
// Returns 'A' or 'B'.
const determineGiveway = (posA, nextPosA, posB) => {
  const courseA = getBearing(posA, nextPosA);
  const bearingToB = getBearing(posA, posB);
  const relBearing = (bearingToB - courseA + 360) % 360;
  return relBearing <= 112.5 ? 'A' : 'B';
};

export const detectCollisions = (allShips, posIndices) => {
  const alerts = [];

  for (let i = 0; i < allShips.length; i++) {
    for (let j = i + 1; j < allShips.length; j++) {
      const shipA = allShips[i];
      const shipB = allShips[j];

      const idxA = posIndices[shipA.id] ?? 0;
      const idxB = posIndices[shipB.id] ?? 0;
      const posA = shipA.trajectory[idxA];
      const posB = shipB.trajectory[idxB];
      if (!posA || !posB) continue;

      // Quick distance filter — skip pairs >500 km apart
      if (haversineKm(posA, posB) > 500) continue;

      const nextA = shipA.trajectory[Math.min(idxA + 1, shipA.trajectory.length - 1)];
      const nextB = shipB.trajectory[Math.min(idxB + 1, shipB.trajectory.length - 1)];

      const { tcpa, cpaKm, approaching } = computeCPATCPA(posA, nextA, posB, nextB);
      if (!approaching) continue;

      const risk = getRisk(cpaKm);
      if (!risk) continue;

      const giveway = determineGiveway(posA, nextA, posB);
      const givewayShip = giveway === 'A' ? shipA : shipB;
      // Each simulation step = ~1 hr of scaled time for display
      const tcpaMin = Math.round(tcpa * 60);

      alerts.push({
        id: `${shipA.id}-${shipB.id}`,
        shipA: { id: shipA.id, name: shipA.name },
        shipB: { id: shipB.id, name: shipB.name },
        cpaKm: Math.round(cpaKm),
        tcpaMin,
        risk,
        givewayName: givewayShip.name,
      });
    }
  }

  const order = { high: 0, medium: 1, low: 2 };
  return alerts.sort((a, b) => order[a.risk] - order[b.risk]);
};

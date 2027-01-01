
const BARAMATI_MAP = {
  south: 18.110,
  west: 74.530,
  north: 18.205,
  east: 74.640,
  centerLat: 18.1575,
  centerLon: 74.5850
};

const SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter"
];

export function createRoadMap(THREE, scene, onStatus = () => {}) {
  const latScale = 111320;
  const lonScale =
    111320 * Math.cos(BARAMATI_MAP.centerLat * Math.PI / 180);

  const roadMaterial = new THREE.MeshStandardMaterial({
    color: 0x303238,
    roughness: 0.95,
    side: THREE.DoubleSide
  });

  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x819b68,
    roughness: 1
  });

  const width =
    (BARAMATI_MAP.east - BARAMATI_MAP.west) * lonScale;
  const depth =
    (BARAMATI_MAP.north - BARAMATI_MAP.south) * latScale;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 300, depth + 300),
    groundMaterial
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  scene.add(ground);

  function toWorld(lat, lon) {
    return {
      x: (lon - BARAMATI_MAP.centerLon) * lonScale,
      z: -(lat - BARAMATI_MAP.centerLat) * latScale
    };
  }

  function roadWidth(type) {
    const widths = {
      motorway: 20,
      trunk: 18,
      primary: 15,
      secondary: 12,
      tertiary: 10,
      residential: 7,
      unclassified: 7,
      service: 5,
      living_street: 5,
      track: 4,
      pedestrian: 4,
      footway: 2,
      path: 2
    };
    return widths[type] || 6;
  }

  function drawRoad(points, roadSize) {
    if (points.length < 2) return;

    const vertices = [];
    const indices = [];
    const half = roadSize / 2;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];

      const dx = after.x - before.x;
      const dz = after.z - before.z;
      const len = Math.hypot(dx, dz) || 1;

      const nx = -dz / len;
      const nz = dx / len;

      vertices.push(
        p.x + nx * half, 0.05, p.z + nz * half,
        p.x - nx * half, 0.05, p.z - nz * half
      );

      if (i < points.length - 1) {
        const k = i * 2;
        indices.push(
          k, k + 1, k + 2,
          k + 1, k + 3, k + 2
        );
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3)
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const mesh = new THREE.Mesh(geometry, roadMaterial);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  async function fetchRoadData() {
    const b = BARAMATI_MAP;
    const bbox = `${b.south},${b.west},${b.north},${b.east}`;

    const query = `
      [out:json][timeout:90];
      way["highway"](${bbox});
      out body geom;
    `;

    let lastError;

    for (const server of SERVERS) {
      try {
        const response = await fetch(server, {
          method: "POST",
          headers: {
            "Content-Type":
              "application/x-www-form-urlencoded;charset=UTF-8"
          },
          body: "data=" + encodeURIComponent(query)
        });

        if (!response.ok) {
          throw new Error("Road server error: " + response.status);
        }

        return await response.json();
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("Road data unavailable");
  }

  async function load() {
    onStatus("Baramati की real roads लोड हो रही हैं...");

    const data = await fetchRoadData();
    let count = 0;

    for (const way of data.elements || []) {
      if (!way.geometry || !way.tags?.highway) continue;

      const points = way.geometry.map(p =>
        toWorld(p.lat, p.lon)
      );

      drawRoad(points, roadWidth(way.tags.highway));
      count++;
    }

    onStatus(`Road map loaded | Road sections: ${count}`);

    return { roads: count };
  }

  return { load };
}

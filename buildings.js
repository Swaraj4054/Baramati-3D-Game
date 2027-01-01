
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

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(13000, 11000),
    new THREE.MeshStandardMaterial({
      color: 0xb8c99b,
      roughness: 1
    })
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.5;
  scene.add(ground);

  function toWorld(lat, lon) {
    return {
      x: (lon - BARAMATI_MAP.centerLon) * lonScale,
      z: -(lat - BARAMATI_MAP.centerLat) * latScale
    };
  }

  function getRoadWidth(type) {
    const widths = {
      motorway: 25,
      trunk: 23,
      primary: 20,
      secondary: 16,
      tertiary: 12,
      unclassified: 9,
      residential: 7,
      living_street: 6,
      service: 5,
      track: 4,
      pedestrian: 3,
      footway: 2,
      path: 2
    };

    return widths[type] || 6;
  }

  function getRoadColor(type) {
    if (["motorway", "trunk", "primary"].includes(type)) {
      return 0x424242;
    }

    if (["secondary", "tertiary"].includes(type)) {
      return 0x555555;
    }

    return 0x686868;
  }

  function drawRoad(points, width, material) {
    if (points.length < 2) return;

    const vertices = [];
    const indices = [];

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];

      const dx = after.x - before.x;
      const dz = after.z - before.z;
      const length = Math.hypot(dx, dz) || 1;

      const nx = -dz / length;
      const nz = dx / length;
      const half = width / 2;

      vertices.push(
        p.x + nx * half, 0.08, p.z + nz * half,
        p.x - nx * half, 0.08, p.z - nz * half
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

    const road = new THREE.Mesh(geometry, material);
    road.receiveShadow = true;
    scene.add(road);
  }

  // Collect road connections for junction detection
  function collectJunctions(ways) {
    const nodes = new Map();

    for (const way of ways) {
      if (!way.geometry || !way.tags?.highway) continue;

      const points = way.geometry;

      for (let i = 0; i < points.length; i++) {
        const point = points[i];
        const key =
          `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;

        if (!nodes.has(key)) {
          nodes.set(key, {
            lat: point.lat,
            lon: point.lon,
            connections: 0,
            maxWidth: 0
          });
        }

        const node = nodes.get(key);
        node.maxWidth = Math.max(
          node.maxWidth,
          getRoadWidth(way.tags.highway)
        );

        if (i > 0) node.connections++;
        if (i < points.length - 1) node.connections++;
      }
    }

    return [...nodes.values()].filter(
      node => node.connections >= 3
    );
  }

  // Draw visible road junctions / chowks
  function drawJunctions(junctions) {
    const material = new THREE.MeshStandardMaterial({
      color: 0x4a4a4a,
      roughness: 0.95
    });

    for (const junction of junctions) {
      const position = toWorld(junction.lat, junction.lon);

      const radius = Math.max(
        7,
        junction.maxWidth * 0.65
      );

      const geometry = new THREE.CircleGeometry(
        radius,
        20
      );

      const mesh = new THREE.Mesh(
        geometry,
        material
      );

      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(
        position.x,
        0.13,
        position.z
      );

      scene.add(mesh);
    }
  }

  async function fetchRoadData() {
    const b = BARAMATI_MAP;
    const bbox =
      `${b.south},${b.west},${b.north},${b.east}`;

    const query = `
      [out:json][timeout:90];
      (
        way["highway"~"motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track"](${bbox});
      );
      out body geom;
    `;

    let lastError;

    for (const server of SERVERS) {
      try {
        onStatus("Baramati road data download हो रहा है...");

        const response = await fetch(server, {
          method: "POST",
          headers: {
            "Content-Type":
              "application/x-www-form-urlencoded;charset=UTF-8"
          },
          body: "data=" + encodeURIComponent(query)
        });

        if (!response.ok) {
          throw new Error(
            "Road server error: " + response.status
          );
        }

        return await response.json();

      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("Road data unavailable");
  }

  async function load() {
    onStatus("Baramati की roads तैयार हो रही हैं...");

    const data = await fetchRoadData();
    const ways = data.elements || [];

    let count = 0;

    // Draw all roads
    for (const way of ways) {
      if (!way.geometry || !way.tags?.highway) continue;

      const points = way.geometry.map(point =>
        toWorld(point.lat, point.lon)
      );

      const type = way.tags.highway;
      const width = getRoadWidth(type);
      const material = new THREE.MeshStandardMaterial({
        color: getRoadColor(type),
        roughness: 0.95,
        side: THREE.DoubleSide
      });

      drawRoad(points, width, material);
      count++;
    }

    // Detect and draw junctions
    onStatus("Road junctions और chowks बनाए जा रहे हैं...");

    const junctions = collectJunctions(ways);
    drawJunctions(junctions);

    onStatus(
      `Roads: ${count} | Junctions: ${junctions.length}`
    );

    return {
      roads: count,
      junctions: junctions.length
    };
  }

  return { load };
}

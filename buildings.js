
const BAR​​AMATI_MAP = {
  // Baramati, MIDC, Jalochi and Vidya Pratishthan coverage
  south: 18.110,
  west: 74.530,
  north: 18.205,
  east: 74.640,
  centerLat: 18.1575,
  centerLon: 74.5850
};

const OVERPASS_SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter"
];

export function createCityMap(THREE, scene, onStatus = () => {}) {
  const obstacles = [];
  const roadMeshes = [];
  const buildingMeshes = [];
  const landmarkLabels = [];
  let mapReady = false;

  const lat0 = BAR​​AMATI_MAP.centerLat * Math.PI / 180;
  const metersPerLat = 111320;
  const metersPerLon = 111320 * Math.cos(lat0);

  function toWorld(lat, lon) {
    return {
      x: (lon - BAR​​AMATI_MAP.centerLon) * metersPerLon,
      z: -(lat - BAR​​AMATI_MAP.centerLat) * metersPerLat
    };
  }

  const materials = {
    ground: new THREE.MeshStandardMaterial({
      color: 0x78945e, roughness: 1
    }),
    road: new THREE.MeshStandardMaterial({
      color: 0x292c30, roughness: 0.96
    }),
    roadEdge: new THREE.MeshStandardMaterial({
      color: 0x77766f, roughness: 1
    }),
    water: new THREE.MeshStandardMaterial({
      color: 0x438eae, roughness: 0.25,
      metalness: 0.12
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x54869a, roughness: 0.28,
      metalness: 0.2
    }),
    windowDark: new THREE.MeshStandardMaterial({
      color: 0x263b48, roughness: 0.45
    }),
    roof: new THREE.MeshStandardMaterial({
      color: 0x8a5540, roughness: 0.9
    }),
    white: new THREE.MeshStandardMaterial({
      color: 0xe4ded0, roughness: 0.85
    })
  };

  function seededColor(id) {
    const colors = [
      0xd8c8ae, 0xe1d9c9, 0xc9d1cf,
      0xd7bca0, 0xbcc9c9, 0xe6dfd1,
      0xc7b7a5, 0xd8d2bd
    ];
    return colors[Math.abs(Number(id) || 0) % colors.length];
  }

  function addLabel(text, x, z, height = 22) {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "rgba(15,25,32,0.88)";
    ctx.fillRect(0, 0, 1024, 180);
    ctx.strokeStyle = "#f3bd38";
    ctx.lineWidth = 8;
    ctx.strokeRect(5, 5, 1014, 170);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 58px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.slice(0, 28), 512, 90);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false
      })
    );
    sprite.position.set(x, height, z);
    sprite.scale.set(65, 11.5, 1);
    scene.add(sprite);
    landmarkLabels.push(sprite);
  }

  function addGround() {
    const width =
      (BAR​​AMATI_MAP.east - BAR​​AMATI_MAP.west) * metersPerLon;
    const depth =
      (BAR​​AMATI_MAP.north - BAR​​AMATI_MAP.south) * metersPerLat;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 500, depth + 500),
      materials.ground
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    scene.add(ground);
  }

  function highwayWidth(tags = {}) {
    const type = tags.highway || "unclassified";
    const widths = {
      motorway: 19,
      trunk: 17,
      primary: 15,
      secondary: 12,
      tertiary: 10,
      residential: 7,
      unclassified: 7,
      service: 5,
      living_street: 5,
      track: 4,
      footway: 2,
      path: 2,
      pedestrian: 4
    };
    return widths[type] || 6;
  }

  function makeRoad(points, width, name = "") {
    if (points.length < 2) return;

    const vertices = [];
    const indices = [];
    const half = width / 2;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];

      const dx = after.x - before.x;
      const dz = after.z - before.z;
      const length = Math.hypot(dx, dz) || 1;
      const nx = -dz / length;
      const nz = dx / length;

      vertices.push(
        p.x + nx * half, 0.04, p.z + nz * half,
        p.x - nx * half, 0.04, p.z - nz * half
      );

      if (i < points.length - 1) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3)
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const mesh = new THREE.Mesh(geometry, materials.road);
    mesh.receiveShadow = true;
    scene.add(mesh);
    roadMeshes.push(mesh);

    // Dashed center line on larger roads
    if (width >= 10) {
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const count = Math.floor(len / 22);

        for (let j = 1; j < count; j += 2) {
          const t = j / count;
          const mark = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.035, 5),
            new THREE.MeshStandardMaterial({ color: 0xe8e1c9 })
          );
          mark.position.set(a.x + dx * t, 0.09, a.z + dz * t);
          mark.rotation.y = Math.atan2(dx, dz);
          scene.add(mark);
        }
      }
    }
  }

  function buildingHeight(tags = {}) {
    if (tags.height) {
      const value = parseFloat(tags.height);
      if (Number.isFinite(value)) return THREE.MathUtils.clamp(value, 3, 90);
    }
    if (tags["building:levels"]) {
      const floors = parseFloat(tags["building:levels"]);
      if (Number.isFinite(floors)) {
        return THREE.MathUtils.clamp(floors * 3.2, 3, 90);
      }
    }

    const type = tags.building;
    if (type === "industrial" || type === "warehouse") return 9;
    if (type === "apartments" || type === "commercial") return 15;
    if (type === "house" || type === "residential") return 7;
    return 6;
  }

  function addBuilding(way) {
    const coords = way.geometry;
    if (!coords || coords.length < 4) return;

    const points = coords.map(p => toWorld(p.lat, p.lon));
    const first = points[0];
    const last = points[points.length - 1];

    if (Math.hypot(first.x - last.x, first.z - last.z) > 3) return;

    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, -points[0].z);
    for (let i = 1; i < points.length - 1; i++) {
      shape.lineTo(points[i].x, -points[i].z);
    }
    shape.closePath();

    const height = buildingHeight(way.tags || {});
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 1
    });

    geometry.rotateX(Math.PI / 2);

    const material = new THREE.MeshStandardMaterial({
      color: seededColor(way.id),
      roughness: 0.88
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.05;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    buildingMeshes.push(mesh);

    // Roof slab
    const roof = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      materials.roof
    );
    roof.rotation.x = -Math.PI / 2;
    roof.position.y = height + 0.08;
    roof.castShadow = true;
    scene.add(roof);

    const xs = points.map(p => p.x);
    const zs = points.map(p => p.z);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);

    obstacles.push({
      minX, maxX, minZ, maxZ,
      centerX: (minX + maxX) / 2,
      centerZ: (minZ + maxZ) / 2
    });
  }

  function addWater(way) {
    if (!way.geometry || way.geometry.length < 2) return;
    const points = way.geometry.map(p => toWorld(p.lat, p.lon));

    const line = new THREE.BufferGeometry().setFromPoints(
      points.map(p => new THREE.Vector3(p.x, -0.05, p.z))
    );
    const mesh = new THREE.Line(
      line,
      new THREE.LineBasicMaterial({
        color: 0x3989b2,
        linewidth: 3
      })
    );
    scene.add(mesh);
  }

  function addLandmark(element) {
    const tags = element.tags || {};
    const name = tags.name || tags["name:en"];
    if (!name || !element.center) return;

    const p = toWorld(element.center.lat, element.center.lon);
    const lower = name.toLowerCase();

    if (
      lower.includes("vidya pratishthan") ||
      lower.includes("baramati") ||
      lower.includes("midc") ||
      lower.includes("jalochi")
    ) {
      addLabel(name, p.x, p.z, 25);
    }
  }

  function pointHitsBuilding(x, z, radius = 2.5) {
    for (const o of obstacles) {
      const dx = Math.max(o.minX - x, 0, x - o.maxX);
      const dz = Math.max(o.minZ - z, 0, z - o.maxZ);
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  async function fetchOverpass() {
    const b = BAR​​AMATI_MAP;
    const bbox = `${b.south},${b.west},${b.north},${b.east}`;

    const query = `
      [out:json][timeout:90];
      (
        way["highway"](${bbox});
        way["building"](${bbox});
        way["waterway"](${bbox});
        way["natural"="water"](${bbox});
        node["name"](${bbox});
        way["name"](${bbox});
        relation["name"](${bbox});
      );
      out body center geom;
    `;

    let lastError;
    for (const server of OVERPASS_SERVERS) {
      try {
        const response = await fetch(server, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
          },
          body: "data=" + encodeURIComponent(query)
        });
        if (!response.ok) throw new Error("Map server error " + response.status);
        return await response.json();
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("Map data could not be loaded");
  }

  async function load() {
    addGround();
    onStatus("OpenStreetMap से Baramati का डेटा लोड हो रहा है...");

    const data = await fetchOverpass();
    const elements = data.elements || [];

    let roads = 0;
    let buildings = 0;

    for (const element of elements) {
      const tags = element.tags || {};

      if (element.type === "way" && tags.highway && element.geometry) {
        const points = element.geometry.map(p => toWorld(p.lat, p.lon));
        makeRoad(points, highwayWidth(tags), tags.name || "");
        roads++;
      }
    }

    onStatus("3D buildings तैयार हो रही हैं...");

    for (const element of elements) {
      const tags = element.tags || {};
      if (
        element.type === "way" &&
        tags.building &&
        element.geometry
      ) {
        addBuilding(element);
        buildings++;
      }
    }

    for (const element of elements) {
      const tags = element.tags || {};
      if (
        element.type === "way" &&
        (tags.waterway || tags.natural === "water")
      ) {
        addWater(element);
      }
      addLandmark(element);
    }

    mapReady = true;
    onStatus(
      `Map loaded | Roads: ${roads} | 3D Buildings: ${buildings}`
    );

    return { roads, buildings };
  }

  return {
    load,
    obstacles,
    pointHitsBuilding,
    get ready() {
      return mapReady;
    }
  };
}

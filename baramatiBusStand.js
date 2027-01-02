import * as THREE from "three";

function createBrickTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#4a3930";
  ctx.fillRect(0, 0, 256, 256);

  const rows = 12;
  const cols = 6;
  const bh = 256 / rows;
  const bw = 256 / cols;
  const colors = ["#b85227", "#a5461f", "#c25a2c", "#9c3f1a"];

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = colors[(r * 5 + c * 7 + 20) % colors.length];
      ctx.fillRect(c * bw + shift + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRingGeometry(rxOuter, rzOuter, rxInner, rzInner, segments = 48) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * rxOuter;
    const y = Math.sin(a) * rzOuter;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  if (rxInner > 0 && rzInner > 0) {
    const hole = new THREE.Path();
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const x = Math.cos(a) * rxInner;
      const y = Math.sin(a) * rzInner;
      if (i === 0) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    }
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 3.5,
    bevelEnabled: false,
    curveSegments: 32
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Builds a compact, realistic Baramati Bus Stand group WITHOUT adding to scene.
 * Place it inside the Baramati AI Editor / placement tool.
 */
export function buildBaramatiBusStand(options = {}) {
  const group = new THREE.Group();
  group.name = "BaramatiBusStand";
  group.userData.kind = "building";
  group.userData.aiBuildingId = "baramati_bus_stand";

  // Compact dimensions (matches city editor building scale)
  const rxOut = options.rxOut ?? 68;
  const rzOut = options.rzOut ?? 44;
  const rxIn = options.rxIn ?? 30;
  const rzIn = options.rzIn ?? 16;
  const wallH = options.wallH ?? 16;
  const roofY = options.roofY ?? 26;

  const brickTex = createBrickTexture();

  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex,
    roughness: 0.85,
    metalness: 0.05
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x333b46,
    roughness: 0.45,
    metalness: 0.55
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf0,
    roughness: 0.55,
    metalness: 0.15,
    side: THREE.DoubleSide
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93cde4,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.55
  });

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xc8c1b6,
    roughness: 0.85
  });

  const courtyardMat = new THREE.MeshStandardMaterial({
    color: 0x9d968c,
    roughness: 0.9
  });

  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: 0xffc966,
    emissiveIntensity: 1.4
  });

  // Base plaza & concourse
  const plaza = new THREE.Mesh(
    createRingGeometry(rxOut + 14, rzOut + 12, 0, 0, 48),
    courtyardMat
  );
  plaza.position.y = 3.6;
  plaza.receiveShadow = true;
  group.add(plaza);

  const concourse = new THREE.Mesh(
    createRingGeometry(rxOut - 2, rzOut - 2, rxIn - 4, rzIn - 3, 48),
    floorMat
  );
  concourse.position.y = 4.2;
  concourse.receiveShadow = true;
  group.add(concourse);

  // Terracotta + glass facade ring (with entrance gaps)
  const segs = 32;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const mid = (a0 + a1) * 0.5;

    const isEntrance =
      Math.abs(Math.sin(mid)) > 0.96 &&
      Math.abs(Math.cos(mid)) < 0.28;

    const x = Math.cos(mid) * (rxOut - 6);
    const z = Math.sin(mid) * (rzOut - 6);
    const len =
      Math.hypot(
        Math.cos(a1) * (rxOut - 6) - x,
        Math.sin(a1) * (rzOut - 6) - z
      ) * 1.05;

    if (!isEntrance) {
      const lower = new THREE.Mesh(
        new THREE.BoxGeometry(len, wallH * 0.58, 3.2),
        brickMat
      );
      lower.position.set(x, wallH * 0.29, z);
      lower.rotation.y = -mid + Math.PI / 2;
      lower.castShadow = true;
      lower.receiveShadow = true;
      group.add(lower);

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(len * 0.95, wallH * 0.36, 1.2),
        glassMat
      );
      glass.position.set(x, wallH * 0.78, z);
      glass.rotation.y = -mid + Math.PI / 2;
      group.add(glass);
    }

    // Inner concourse wall
    const ix = Math.cos(mid) * (rxIn + 3);
    const iz = Math.sin(mid) * (rzIn + 3);
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.7, wallH * 0.62, 2.2),
      brickMat
    );
    inner.position.set(ix, wallH * 0.31, iz);
    inner.rotation.y = -mid + Math.PI / 2;
    inner.castShadow = true;
    group.add(inner);
  }

  // Ring canopy roof (no bevel hole glitch)
  const roof = new THREE.Mesh(
    createRingGeometry(rxOut + 11, rzOut + 9, rxIn - 6, rzIn - 4, 56),
    roofMat
  );
  roof.position.y = roofY + 3.5;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Tilted steel pillars
  const pillarCount = 14;
  for (let i = 0; i < pillarCount; i++) {
    const a = (i / pillarCount) * Math.PI * 2;
    const start = new THREE.Vector3(
      Math.cos(a) * (rxOut + 3),
      0,
      Math.sin(a) * (rzOut + 2)
    );
    const end = new THREE.Vector3(
      Math.cos(a) * (rxOut + 8),
      roofY,
      Math.sin(a) * (rzOut + 6)
    );
    const dir = new THREE.Vector3().subVectors(end, start);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.95, dir.length(), 8),
      steelMat
    );
    pillar.position.copy(start).addScaledVector(dir, 0.5);
    pillar.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Under-canopy lights & interior benches
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.4, 8),
      lightMat
    );
    lamp.position.set(
      Math.cos(a) * ((rxOut + rxIn) * 0.5),
      roofY - 0.5,
      Math.sin(a) * ((rzOut + rzIn) * 0.5)
    );
    group.add(lamp);
  }

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 2.5), steelMat);
    bench.position.set(
      Math.cos(a) * (rxIn + 9),
      1.3,
      Math.sin(a) * (rzIn + 6)
    );
    bench.rotation.y = -a + Math.PI / 2;
    group.add(bench);
  }

  group.scale.setScalar(options.scale ?? 1);
  return group;
}

/**
 * Registers Baramati Bus Stand in the AI Editor catalog/registry.
 * Does NOT spawn anything on the map automatically.
 */
export function registerBusStandInAIEditor(target) {
  if (!target) return;

  const entry = {
    id: "baramati_bus_stand",
    name: "Baramati Bus Stand",
    category: "landmark",
    create: opts => buildBaramatiBusStand(opts)
  };

  if (Array.isArray(target.buildings)) {
    const idx = target.buildings.findIndex(b => b.id === entry.id);
    if (idx >= 0) target.buildings[idx] = entry;
    else target.buildings.push(entry);
  } else if (target.catalog && typeof target.catalog === "object") {
    target.catalog[entry.id] = entry;
  } else if (typeof target.registerBuilding === "function") {
    target.registerBuilding(entry);
  }
}

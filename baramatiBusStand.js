import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

function makeCanvasTexture(drawFn, repeatX = 1, repeatY = 1, isColor = true) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  drawFn(ctx, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBrickMaps(repeatX = 10, repeatY = 2) {
  const colorMap = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#4b3b32";
    ctx.fillRect(0, 0, w, h);

    const rows = 16;
    const cols = 8;
    const bh = h / rows;
    const bw = w / cols;
    const palette = ["#b85227", "#a8461f", "#c55c2e", "#9e3f1b", "#b24d24"];

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const base = palette[(r * 7 + c * 13 + 25) % palette.length];
        ctx.fillStyle = base;
        ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);

        ctx.fillStyle = "rgba(255,220,190,0.08)";
        ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, 3);
      }
    }
  }, repeatX, repeatY, true);

  const bumpMap = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#303030";
    ctx.fillRect(0, 0, w, h);

    const rows = 16;
    const cols = 8;
    const bh = h / rows;
    const bw = w / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const v = 175 + ((r * 11 + c * 5 + 30) % 55);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(c * bw + offset + 3, r * bh + 3, bw - 6, bh - 6);
      }
    }
  }, repeatX, repeatY, false);

  return { colorMap, bumpMap };
}

function createPaverMaps(repeatX = 24, repeatY = 24, baseHex = "#b9b2a8", jointHex = "#68625b") {
  const colorMap = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    const grid = 8;
    const step = w / grid;
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const shade = ((x * 17 + y * 31) % 19) - 9;
        ctx.fillStyle = shade >= 0 ? `rgba(255,250,240,${shade * 0.012})` : `rgba(30,26,22,${-shade * 0.012})`;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }

    ctx.strokeStyle = jointHex;
    ctx.lineWidth = 3;
    for (let i = 0; i <= grid; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  }, repeatX, repeatY, true);

  const bumpMap = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    const grid = 8;
    const step = w / grid;
    ctx.strokeStyle = "#353535";
    ctx.lineWidth = 4;
    for (let i = 0; i <= grid; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  }, repeatX, repeatY, false);

  return { colorMap, bumpMap };
}

function createSignTexture(text, subText = "") {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#161d29";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#f5b942";
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  ctx.fillStyle = "#fff6dc";
  ctx.font = "bold 74px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, subText ? 98 : 128);

  if (subText) {
    ctx.fillStyle = "#9ec5e8";
    ctx.font = "600 36px sans-serif";
    ctx.fillText(subText, canvas.width / 2, 178);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createBaramatiBusStand(scene, options = {}, renderer = null) {
  const group = new THREE.Group();
  group.name = "BaramatiBusStand";
  group.userData.kind = "building";

  // Environment reflections for realistic glass & metal canopy
  if (renderer && !scene.environment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.75;
    pmrem.dispose();
  }

  const outerRadiusX = options.outerRadiusX ?? 340;
  const outerRadiusZ = options.outerRadiusZ ?? 220;
  const innerRadiusX = options.innerRadiusX ?? 165;
  const innerRadiusZ = options.innerRadiusZ ?? 85;
  const wallHeight = options.wallHeight ?? 68;
  const roofY = options.roofY ?? 112;

  const brickMaps = createBrickMaps(8, 1);
  const courtyardMaps = createPaverMaps(18, 18, "#9b958b", "#5c5750");
  const concourseMaps = createPaverMaps(12, 12, "#d8d1c7", "#8f887e");

  const brickMat = new THREE.MeshStandardMaterial({
    map: brickMaps.colorMap,
    bumpMap: brickMaps.bumpMap,
    bumpScale: 1.6,
    roughness: 0.86,
    metalness: 0.06
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x2d3540,
    roughness: 0.34,
    metalness: 0.85
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe3e8ef,
    bumpMap: courtyardMaps.bumpMap,
    bumpScale: 0.35,
    roughness: 0.28,
    metalness: 0.62,
    side: THREE.DoubleSide
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9cd8ef,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.55,
    transparent: true,
    opacity: 0.52,
    ior: 1.5,
    reflectivity: 0.9
  });

  const courtyardMat = new THREE.MeshStandardMaterial({
    map: courtyardMaps.colorMap,
    bumpMap: courtyardMaps.bumpMap,
    bumpScale: 0.9,
    roughness: 0.9
  });

  const floorMat = new THREE.MeshStandardMaterial({
    map: concourseMaps.colorMap,
    bumpMap: concourseMaps.bumpMap,
    bumpScale: 0.5,
    roughness: 0.45,
    metalness: 0.08
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7c4d2b,
    roughness: 0.72,
    metalness: 0.05
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x2d6a3e,
    roughness: 0.82
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4f3728,
    roughness: 0.95
  });

  const downlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: 0xffcf78,
    emissiveIntensity: 2.2,
    roughness: 0.2
  });

  function createRingShape(rxOuter, rzOuter, rxInner, rzInner, segments = 72) {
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
    return shape;
  }

  // 1. Exterior & Interior Walkable Floors
  const plazaGeo = new THREE.ShapeGeometry(
    createRingShape(outerRadiusX + 160, outerRadiusZ + 140, 0, 0, 72)
  );
  plazaGeo.rotateX(-Math.PI / 2);
  const plaza = new THREE.Mesh(plazaGeo, courtyardMat);
  plaza.position.y = 0.3;
  plaza.receiveShadow = true;
  plaza.userData.kind = "road";
  group.add(plaza);

  const concourseGeo = new THREE.ShapeGeometry(
    createRingShape(outerRadiusX - 6, outerRadiusZ - 6, innerRadiusX - 20, innerRadiusZ - 16, 72)
  );
  concourseGeo.rotateX(-Math.PI / 2);
  const concourse = new THREE.Mesh(concourseGeo, floorMat);
  concourse.position.y = 1.2;
  concourse.receiveShadow = true;
  concourse.userData.kind = "road";
  group.add(concourse);

  // 2. Terracotta + Glass Facade Segments
  const segCount = 52;
  const midRx = (outerRadiusX + innerRadiusX) * 0.5;
  const midRz = (outerRadiusZ + innerRadiusZ) * 0.5;

  for (let i = 0; i < segCount; i++) {
    const angle = (i / segCount) * Math.PI * 2;
    const nextAngle = ((i + 1) / segCount) * Math.PI * 2;
    const midAngle = (angle + nextAngle) * 0.5;

    const isEntrance =
      Math.abs(Math.sin(midAngle)) > 0.965 &&
      Math.abs(Math.cos(midAngle)) < 0.26;

    const x = Math.cos(midAngle) * (outerRadiusX - 24);
    const z = Math.sin(midAngle) * (outerRadiusZ - 24);
    const segLen =
      Math.hypot(
        Math.cos(nextAngle) * (outerRadiusX - 24) - x,
        Math.sin(nextAngle) * (outerRadiusZ - 24) - z
      ) * 1.05;

    if (!isEntrance) {
      const lowerWall = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, wallHeight * 0.56, 15),
        brickMat
      );
      lowerWall.position.set(x, wallHeight * 0.28, z);
      lowerWall.rotation.y = -midAngle + Math.PI / 2;
      lowerWall.castShadow = true;
      lowerWall.receiveShadow = true;
      group.add(lowerWall);

      const ledge = new THREE.Mesh(
        new THREE.BoxGeometry(segLen * 1.02, 3.2, 19),
        steelMat
      );
      ledge.position.set(x, wallHeight * 0.56, z);
      ledge.rotation.y = -midAngle + Math.PI / 2;
      group.add(ledge);

      const glassWall = new THREE.Mesh(
        new THREE.BoxGeometry(segLen * 0.96, wallHeight * 0.4, 5),
        glassMat
      );
      glassWall.position.set(x, wallHeight * 0.77, z);
      glassWall.rotation.y = -midAngle + Math.PI / 2;
      group.add(glassWall);
    }

    const ix = Math.cos(midAngle) * (innerRadiusX + 10);
    const iz = Math.sin(midAngle) * (innerRadiusZ + 10);
    const innerWall = new THREE.Mesh(
      new THREE.BoxGeometry(segLen * 0.74, wallHeight * 0.66, 10),
      brickMat
    );
    innerWall.position.set(ix, wallHeight * 0.33, iz);
    innerWall.rotation.y = -midAngle + Math.PI / 2;
    innerWall.castShadow = true;
    innerWall.receiveShadow = true;
    group.add(innerWall);
  }

  // 3. Sculpted Wave Ring Canopy Roof
  const roofGeo = new THREE.ExtrudeGeometry(
    createRingShape(outerRadiusX + 56, outerRadiusZ + 48, innerRadiusX - 30, innerRadiusZ - 22, 80),
    {
      depth: 11,
      bevelEnabled: true,
      bevelThickness: 3.5,
      bevelSize: 4.5,
      bevelSegments: 4,
      curveSegments: 56
    }
  );
  roofGeo.rotateX(Math.PI / 2);

  const pos = roofGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const wave = Math.sin(vx * 0.014) * 10 + Math.cos(vz * 0.021) * 7;
    pos.setY(i, pos.getY(i) + wave);
  }
  roofGeo.computeVertexNormals();

  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.y = roofY + 12;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1, 5.8, 12, 72),
    steelMat
  );
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(outerRadiusX + 58, outerRadiusZ + 50, 1);
  rim.position.y = roofY + 6;
  group.add(rim);

  // 4. Tilted Steel Pillars (Signature Clusters)
  const pillarClusters = 9;
  for (let c = 0; c < pillarClusters; c++) {
    const baseAngle = (c / pillarClusters) * Math.PI * 2;
    for (let s = -1; s <= 1; s++) {
      const a = baseAngle + s * 0.032;
      const start = new THREE.Vector3(
        Math.cos(a) * (outerRadiusX + 14),
        0,
        Math.sin(a) * (outerRadiusZ + 10)
      );
      const end = new THREE.Vector3(
        Math.cos(a + s * 0.025) * (outerRadiusX + 38),
        roofY + 5,
        Math.sin(a + s * 0.025) * (outerRadiusZ + 32)
      );
      const dir = new THREE.Vector3().subVectors(end, start);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 3.8, dir.length(), 12),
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
  }

  // 5. Ceiling Downlights & Signage
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.5, 1.4, 12),
      downlightMat
    );
    lamp.position.set(
      Math.cos(a) * (midRx + 16),
      roofY - 1.5,
      Math.sin(a) * (midRz + 12)
    );
    group.add(lamp);
  }

  const signMat = new THREE.MeshStandardMaterial({
    map: createSignTexture("BARAMATI BUS STAND", "MSRTC • ARRIVALS & DEPARTURES"),
    roughness: 0.35
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(130, 32, 4), signMat);
  signBoard.position.set(0, 24, outerRadiusZ - 14);
  group.add(signBoard);

  // 6. Interior Counters, Benches & Courtyard Landscaping
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const benchGroup = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 10), woodMat);
    seat.position.y = 6.5;
    seat.castShadow = true;
    benchGroup.add(seat);

    for (const lx of [-11, 11]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(3, 6.5, 8), steelMat);
      leg.position.set(lx, 3.25, 0);
      benchGroup.add(leg);
    }
    benchGroup.position.set(
      Math.cos(a) * (innerRadiusX + 38),
      1.2,
      Math.sin(a) * (innerRadiusZ + 30)
    );
    benchGroup.rotation.y = -a + Math.PI / 2;
    group.add(benchGroup);
  }

  // Ticket/inquiry kiosk in concourse
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(46, 16, 18), woodMat);
  kiosk.position.set(0, 9, innerRadiusZ + 44);
  kiosk.castShadow = true;
  group.add(kiosk);

  // Courtyard trees
  const treeCoords = [
    [-55, -18], [55, 16], [0, -28], [-88, 22], [86, -22], [-25, 25]
  ];
  for (const [tx, tz] of treeCoords) {
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, 6, 16), brickMat);
    planter.position.set(tx, 3.2, tz);
    planter.receiveShadow = true;
    group.add(planter);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 26, 10), trunkMat);
    trunk.position.set(tx, 16, tz);
    trunk.castShadow = true;
    group.add(trunk);

    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(19, 2), foliageMat);
    crown.position.set(tx, 35, tz);
    crown.castShadow = true;
    group.add(crown);
  }

  // Warm interior lighting
  const warmLight = new THREE.PointLight(0xffcf87, 4.5, 780);
  warmLight.position.set(0, roofY - 14, 0);
  group.add(warmLight);

  group.position.set(options.x ?? 0, options.y ?? 0, options.z ?? 0);
  group.scale.setScalar(options.scale ?? 1);

  scene.add(group);
  return group;
}

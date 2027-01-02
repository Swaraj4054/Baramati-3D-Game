
const activeVehicles = [];
const roadNetwork = [];

let animationStarted = false;
let lastTime = 0;

const VEHICLE_TYPES = [
  { type: "car", color: 0xe53935, speed: 150 },
  { type: "car", color: 0x1976d2, speed: 145 },
  { type: "car", color: 0xfbc02d, speed: 155 },
  { type: "bike", color: 0x222222, speed: 190 },
  { type: "scooter", color: 0xffffff, speed: 130 },
  { type: "auto", color: 0x168c45, speed: 105 },
  { type: "bus", color: 0xff9800, speed: 90 },
  { type: "truck", color: 0x607d8b, speed: 85 },
  { type: "tempo", color: 0x8e24aa, speed: 110 },
  { type: "cycle", color: 0xeeeeee, speed: 65 },
  { type: "ambulance", color: 0xffffff, speed: 175 },
  { type: "police", color: 0xeeeeee, speed: 170 },
  { type: "tractor", color: 0x2e7d32, speed: 70 }
];

function material(THREE, color) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75
  });
}

function makeVehicle(THREE, info) {
  const group = new THREE.Group();
  const { type, color } = info;

  const bodyMaterial = material(THREE, color);
  const darkMaterial = material(THREE, 0x222222);

  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x9ed5e8,
    roughness: 0.25
  });

  let length = 42;
  let width = 22;
  let height = 15;

  if (["bike", "scooter", "cycle"].includes(type)) {
    length = 35;
    width = 12;
    height = 12;
  } else if (type === "bus") {
    length = 75;
    width = 27;
    height = 35;
  } else if (type === "truck" || type === "tractor") {
    length = 70;
    width = 27;
    height = 30;
  } else if (type === "auto" || type === "tempo") {
    length = 42;
    width = 24;
    height = 23;
  }

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, length),
    bodyMaterial
  );

  body.position.y = height / 2 + 5;
  group.add(body);

  if (!["bike", "scooter", "cycle"].includes(type)) {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(
        width * 0.88,
        height * 0.75,
        length * 0.42
      ),
      glassMaterial
    );

    cabin.position.set(
      0,
      height + height * 0.32,
      -length * 0.08
    );

    group.add(cabin);
  }

  if (type === "truck" || type === "tempo") {
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(width, height * 0.8, length * 0.48),
      bodyMaterial
    );

    cargo.position.set(
      0,
      height * 0.9,
      length * 0.24
    );

    group.add(cargo);
  }

  const wheelRadius =
    type === "bike" || type === "cycle" ? 5 : 7;

  const wheelPositions = [
    [-width / 2, wheelRadius, -length * 0.32],
    [width / 2, wheelRadius, -length * 0.32],
    [-width / 2, wheelRadius, length * 0.32],
    [width / 2, wheelRadius, length * 0.32]
  ];

  wheelPositions.forEach(position => {
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(
        wheelRadius,
        wheelRadius,
        type === "bike" ? 4 : 5,
        12
      ),
      darkMaterial
    );

    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(...position);
    group.add(wheel);
  });

  group.userData.vehicleType = type;
  group.userData.vehicleLength = length;

  return group;
}

// Find where two roads intersect in the X-Z plane.
function segmentIntersection(a, b, c, d) {
  const rx = b.x - a.x;
  const rz = b.z - a.z;

  const sx = d.x - c.x;
  const sz = d.z - c.z;

  const denominator = rx * sz - rz * sx;

  if (Math.abs(denominator) < 0.0001) {
    return null;
  }

  const qx = c.x - a.x;
  const qz = c.z - a.z;

  const u = (qx * sz - qz * sx) / denominator;
  const v = (qx * rz - qz * rx) / denominator;

  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return null;
  }

  return { u, v };
}

function addJunction(first, second, tFirst, tSecond) {
  const duplicate = first.junctions.some(junction =>
    junction.road === second &&
    Math.abs(junction.t - tFirst) < 0.015 &&
    Math.abs(junction.otherT - tSecond) < 0.015
  );

  if (duplicate) return;

  first.junctions.push({
    road: second,
    t: tFirst,
    otherT: tSecond
  });

  second.junctions.push({
    road: first,
    t: tSecond,
    otherT: tFirst
  });
}

// Detect T-junctions and crossing roads, including middle-road connections.
function detectJunctions(newRoad) {
  const divisions = 120;

  const newPoints = [];

  for (let i = 0; i <= divisions; i++) {
    newPoints.push(newRoad.curve.getPointAt(i / divisions));
  }

  for (const oldRoad of roadNetwork) {
    if (oldRoad === newRoad) continue;

    const oldPoints = [];

    for (let i = 0; i <= divisions; i++) {
      oldPoints.push(oldRoad.curve.getPointAt(i / divisions));
    }

    for (let i = 0; i < divisions; i++) {
      const a = newPoints[i];
      const b = newPoints[i + 1];

      for (let j = 0; j < divisions; j++) {
        const c = oldPoints[j];
        const d = oldPoints[j + 1];

        const hit = segmentIntersection(a, b, c, d);

        if (!hit) continue;

        const newT = (i + hit.u) / divisions;
        const oldT = (j + hit.v) / divisions;

        addJunction(newRoad, oldRoad, newT, oldT);
      }
    }
  }

  console.log(
    "Road junctions detected:",
    newRoad.junctions.length
  );
}

// Find the next junction crossed by a vehicle.
function findNextJunction(vehicle, oldT, newT) {
  const direction = vehicle.direction;

  const crossed = vehicle.road.junctions
    .filter(junction => {
      if (direction > 0) {
        return junction.t > oldT + 0.00001 &&
               junction.t <= newT;
      }

      return junction.t < oldT - 0.00001 &&
             junction.t >= newT;
    })
    .sort((a, b) =>
      direction > 0
        ? a.t - b.t
        : b.t - a.t
    );

  return crossed[0] || null;
}

// Choose a lane on the connected road that moves away from the junction.
function chooseOutgoingLane(road, junctionT) {
  const candidates = [];

  for (const lane of road.lanes) {
    if (junctionT < 0.02 && lane.direction < 0) {
      continue;
    }

    if (junctionT > 0.98 && lane.direction > 0) {
      continue;
    }

    candidates.push(lane);
  }

  if (!candidates.length) return null;

  return candidates[
    Math.floor(Math.random() * candidates.length)
  ];
}

function switchAtJunction(vehicle, junction) {
  const nextRoad = junction.road;

  const lane = chooseOutgoingLane(
    nextRoad,
    junction.otherT
  );

  if (!lane) return false;

  vehicle.road = nextRoad;
  vehicle.curve = nextRoad.curve;
  vehicle.curveLength = nextRoad.curveLength;

  vehicle.direction = lane.direction;
  vehicle.laneOffset = lane.offset;

  const smallStep = 0.002;

  vehicle.t = Math.max(
    0,
    Math.min(
      1,
      junction.otherT + vehicle.direction * smallStep
    )
  );

  return true;
}

// Remove vehicles belonging to a deleted custom road.
export function removeTrafficFromRoad(roadGroup) {
  const road = roadNetwork.find(
    item => item.group === roadGroup
  );

  if (!road) return;

  for (let i = activeVehicles.length - 1; i >= 0; i--) {
    const vehicle = activeVehicles[i];

    if (vehicle.road === road) {
      vehicle.mesh.parent?.remove(vehicle.mesh);
      activeVehicles.splice(i, 1);
    }
  }

  // Remove all junction references to this road.
  for (const otherRoad of roadNetwork) {
    otherRoad.junctions = otherRoad.junctions.filter(
      junction => junction.road !== road
    );
  }

  const index = roadNetwork.indexOf(road);

  if (index !== -1) {
    roadNetwork.splice(index, 1);
  }
}

function updateVehicle(vehicle, delta) {
  const oldT = vehicle.t;

  const movement =
    (vehicle.speed * delta * vehicle.direction) /
    vehicle.curveLength;

  let nextT = oldT + movement;

  // Check whether this vehicle reaches a road junction.
  const junction = findNextJunction(
    vehicle,
    oldT,
    nextT
  );

  if (junction) {
    if (switchAtJunction(vehicle, junction)) {
      nextT = vehicle.t;
    }
  }

  // No connected road: continue from the opposite end.
  if (nextT > 1) {
    nextT -= 1;
  } else if (nextT < 0) {
    nextT += 1;
  }

  vehicle.t = nextT;

  const point = vehicle.curve.getPointAt(vehicle.t);

  const tangent = vehicle.curve
    .getTangentAt(vehicle.t)
    .normalize();

  const side = new vehicle.THREE.Vector3()
    .crossVectors(
      tangent,
      new vehicle.THREE.Vector3(0, 1, 0)
    )
    .normalize();

  const position = point.clone().addScaledVector(
    side,
    vehicle.laneOffset
  );

  vehicle.mesh.position.set(
    position.x,
    7,
    position.z
  );

  let angle = Math.atan2(tangent.x, tangent.z);

  if (vehicle.direction < 0) {
    angle += Math.PI;
  }

  vehicle.mesh.rotation.y = angle;
}

function startTrafficAnimation() {
  if (animationStarted) return;

  animationStarted = true;
  lastTime = performance.now();

  function animate(now) {
    const delta = Math.min(
      (now - lastTime) / 1000,
      0.05
    );

    lastTime = now;

    for (const vehicle of activeVehicles) {
      updateVehicle(vehicle, delta);
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

export function addTrafficToRoad(
  THREE,
  scene,
  curve,
  width,
  laneCount,
  trafficDirection,
  roadGroup = null
) {
  const curveLength = curve.getLength();

  if (!Number.isFinite(curveLength) || curveLength < 100) {
    console.warn("Traffic: Road is too short.");
    return;
  }

  const road = {
    group: roadGroup,
    curve,
    curveLength,
    width,
    laneCount,
    junctions: [],
    lanes: []
  };

  const dividerWidth =
    trafficDirection === "both" && laneCount >= 2
      ? Math.min(5, width * 0.06)
      : 0;

  const usableWidth = width - dividerWidth - 4;
  const laneWidth = usableWidth / laneCount;

  const directionCount =
    trafficDirection === "both" ? 2 : 1;

  const lanesPerDirection =
    Math.ceil(laneCount / directionCount);

  for (let lane = 0; lane < laneCount; lane++) {
    const laneOffset =
      -width / 2 + (lane + 0.5) * laneWidth;

    const direction =
      trafficDirection === "both"
        ? (lane < lanesPerDirection ? 1 : -1)
        : 1;

    road.lanes.push({
      offset: laneOffset,
      direction
    });
  }

  // Register this road before detecting its intersections.
  roadNetwork.push(road);

  // Detect intersections against all previously drawn roads.
  detectJunctions(road);

  for (let lane = 0; lane < road.lanes.length; lane++) {
    const laneInfo = road.lanes[lane];

    const vehicleCount = Math.max(
      1,
      Math.min(4, Math.floor(curveLength / 900))
    );

    for (let i = 0; i < vehicleCount; i++) {
      const vehicleInfo =
        VEHICLE_TYPES[
          (lane * 3 + i * 5) % VEHICLE_TYPES.length
        ];

      const mesh = makeVehicle(THREE, vehicleInfo);

      const startT =
        laneInfo.direction > 0
          ? (i + 0.5) / vehicleCount
          : 1 - (i + 0.5) / vehicleCount;

      const vehicle = {
        THREE,
        road,
        mesh,
        curve,
        curveLength,
        laneOffset: laneInfo.offset,
        direction: laneInfo.direction,
        speed: vehicleInfo.speed,
        t: startT
      };

      activeVehicles.push(vehicle);
      scene.add(mesh);
    }
  }

  startTrafficAnimation();

  console.log(
    "Traffic added:",
    road.junctions.length,
    "junctions;",
    activeVehicles.length,
    "active vehicles."
  );
}

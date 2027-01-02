
const activeVehicles = [];
const roadNetwork = [];

let animationStarted = false;
let lastTime = 0;

const SAFE_GAP = 90;
const FOLLOW_DISTANCE = 320;
const LANE_TOLERANCE = 3;

const VEHICLE_TYPES = [
  { type: "car", color: 0xe53935, speed: 220 },
  { type: "car", color: 0x1976d2, speed: 210 },
  { type: "car", color: 0xfbc02d, speed: 230 },
  { type: "bike", color: 0x222222, speed: 250 },
  { type: "scooter", color: 0xffffff, speed: 180 },
  { type: "auto", color: 0x168c45, speed: 160 },
  { type: "bus", color: 0xff9800, speed: 125 },
  { type: "truck", color: 0x607d8b, speed: 120 },
  { type: "tempo", color: 0x8e24aa, speed: 150 },
  { type: "cycle", color: 0xeeeeee, speed: 100 },
  { type: "ambulance", color: 0xffffff, speed: 240 },
  { type: "police", color: 0xeeeeee, speed: 235 },
  { type: "tractor", color: 0x2e7d32, speed: 105 }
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

// Find the nearest vehicle ahead in the same lane.
function getVehicleAhead(vehicle) {
  let closest = null;
  let closestDistance = Infinity;

  for (const other of activeVehicles) {
    if (other === vehicle) continue;
    if (other.road !== vehicle.road) continue;
    if (other.direction !== vehicle.direction) continue;

    if (
      Math.abs(other.laneOffset - vehicle.laneOffset) >
      LANE_TOLERANCE
    ) continue;

    const distanceAlongRoad =
      vehicle.direction > 0
        ? other.t - vehicle.t
        : vehicle.t - other.t;

    // Do not treat vehicles behind as vehicles ahead.
    if (distanceAlongRoad <= 0) continue;

    const distance =
      distanceAlongRoad * vehicle.curveLength;

    if (distance < closestDistance) {
      closestDistance = distance;
      closest = other;
    }
  }

  if (!closest) return null;

  return {
    vehicle: closest,
    distance: closestDistance
  };
}

// Calculate speed according to the safe distance.
function calculateVehicleSpeed(vehicle) {
  const ahead = getVehicleAhead(vehicle);

  if (!ahead) return vehicle.speed;

  const leader = ahead.vehicle;

  const vehicleLength =
    vehicle.mesh.userData.vehicleLength || 42;

  const leaderLength =
    leader.mesh.userData.vehicleLength || 42;

  const minimumGap =
    SAFE_GAP + (vehicleLength + leaderLength) / 2;

  const actualGap = ahead.distance;

  if (actualGap <= minimumGap) return 0;

  if (actualGap >= FOLLOW_DISTANCE) {
    return vehicle.speed;
  }

  const availableGap = actualGap - minimumGap;

  const ratio = Math.max(
    0,
    Math.min(
      1,
      availableGap / (FOLLOW_DISTANCE - minimumGap)
    )
  );

  const leaderSpeed =
    leader.currentSpeed ?? leader.speed;

  return Math.min(
    vehicle.speed,
    leaderSpeed + ratio * 65
  );
}

function updateTrafficSpeeds() {
  const speeds = new Map();

  for (const vehicle of activeVehicles) {
    speeds.set(
      vehicle,
      calculateVehicleSpeed(vehicle)
    );
  }

  for (const vehicle of activeVehicles) {
    vehicle.targetSpeed = speeds.get(vehicle);
  }
}

// Remove traffic when its road is deleted.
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

  const index = roadNetwork.indexOf(road);

  if (index !== -1) {
    roadNetwork.splice(index, 1);
  }
}

// Update a vehicle while maintaining lane position.
function updateVehicle(vehicle, delta) {
  const targetSpeed =
    vehicle.targetSpeed ?? vehicle.speed;

  const acceleration = 120;
  const braking = 380;

  const rate =
    targetSpeed < vehicle.currentSpeed
      ? braking
      : acceleration;

  const difference =
    targetSpeed - vehicle.currentSpeed;

  vehicle.currentSpeed +=
    Math.sign(difference) *
    Math.min(Math.abs(difference), rate * delta);

  let movement =
    (vehicle.currentSpeed * delta) /
    vehicle.curveLength;

  const ahead = getVehicleAhead(vehicle);

  if (ahead) {
    const vehicleLength =
      vehicle.mesh.userData.vehicleLength || 42;

    const leaderLength =
      ahead.vehicle.mesh.userData.vehicleLength || 42;

    const minimumGap =
      SAFE_GAP + (vehicleLength + leaderLength) / 2;

    const availableDistance =
      ahead.distance - minimumGap;

    movement = Math.min(
      movement,
      Math.max(0, availableDistance) /
        vehicle.curveLength
    );
  }

  const nextT =
    vehicle.t + movement * vehicle.direction;

  // Remove vehicle at the end instead of teleporting it
  // through the middle of the road.
  if (nextT >= 1 || nextT <= 0) {
    vehicle.mesh.parent?.remove(vehicle.mesh);

    const index = activeVehicles.indexOf(vehicle);

    if (index !== -1) {
      activeVehicles.splice(index, 1);
    }

    return;
  }

  vehicle.t = nextT;

  const point =
    vehicle.curve.getPointAt(vehicle.t);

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

// Update vehicles in front-to-back order.
function updateAllVehicles(delta) {
  updateTrafficSpeeds();

  const orderedVehicles = [...activeVehicles];

  orderedVehicles.sort((a, b) => {
    if (
      a.road !== b.road ||
      a.direction !== b.direction ||
      Math.abs(a.laneOffset - b.laneOffset) >
        LANE_TOLERANCE
    ) {
      return 0;
    }

    return a.direction > 0
      ? b.t - a.t
      : a.t - b.t;
  });

  for (const vehicle of orderedVehicles) {
    if (activeVehicles.includes(vehicle)) {
      updateVehicle(vehicle, delta);
    }
  }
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

    updateAllVehicles(delta);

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

  if (
    !Number.isFinite(curveLength) ||
    curveLength < 100
  ) {
    console.warn("Traffic: Road is too short.");
    return;
  }

  const road = {
    group: roadGroup,
    curve,
    curveLength,
    width,
    laneCount,
    lanes: []
  };

  const dividerWidth =
    trafficDirection === "both" && laneCount >= 2
      ? Math.min(5, width * 0.06)
      : 0;

  const usableWidth =
    width - dividerWidth - 4;

  const laneWidth =
    usableWidth / laneCount;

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

  roadNetwork.push(road);

  for (
    let lane = 0;
    lane < road.lanes.length;
    lane++
  ) {
    const laneInfo = road.lanes[lane];

    const vehicleCount = Math.max(
      1,
      Math.min(4, Math.floor(curveLength / 1100))
    );

    for (let i = 0; i < vehicleCount; i++) {
      const vehicleInfo =
        VEHICLE_TYPES[
          (lane * 3 + i * 5) %
          VEHICLE_TYPES.length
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
        currentSpeed: vehicleInfo.speed,
        targetSpeed: vehicleInfo.speed,
        t: startT
      };

      activeVehicles.push(vehicle);
      scene.add(mesh);
    }
  }

  startTrafficAnimation();

  console.log(
    "Traffic added:",
    activeVehicles.length,
    "active vehicles."
  );
}

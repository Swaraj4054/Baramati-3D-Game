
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

function material(THREE, color, metalness = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75,
    metalness
  });
}

function makeVehicle(THREE, vehicleInfo) {
  const group = new THREE.Group();
  const { type, color } = vehicleInfo;

  const bodyMaterial = material(THREE, color);
  const darkMaterial = material(THREE, 0x222222);
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x9ed5e8,
    roughness: 0.25,
    metalness: 0.1
  });

  let length = 42;
  let width = 22;
  let height = 15;

  if (type === "bike" || type === "scooter" || type === "cycle") {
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

  if (type !== "bike" && type !== "scooter" && type !== "cycle") {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.88, height * 0.75, length * 0.42),
      glassMaterial
    );
    cabin.position.set(0, height + height * 0.32, -length * 0.08);
    group.add(cabin);
  }

  if (type === "truck" || type === "tempo") {
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(width, height * 0.8, length * 0.48),
      bodyMaterial
    );
    cargo.position.set(0, height * 0.9, length * 0.24);
    group.add(cargo);
  }

  if (type === "tractor") {
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(2, 2, 15, 8),
      darkMaterial
    );
    exhaust.position.set(-width * 0.25, height + 10, -length * 0.2);
    group.add(exhaust);
  }

  const wheelRadius = type === "bike" || type === "cycle" ? 5 : 7;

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

  for (const x of [-width * 0.32, width * 0.32]) {
    const light = new THREE.Mesh(
      new THREE.BoxGeometry(5, 4, 2),
      new THREE.MeshBasicMaterial({ color: 0xffffcc })
    );
    light.position.set(x, height * 0.55 + 5, length / 2 + 1);
    group.add(light);
  }

  for (const x of [-width * 0.32, width * 0.32]) {
    const light = new THREE.Mesh(
      new THREE.BoxGeometry(5, 4, 2),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    light.position.set(x, height * 0.55 + 5, -length / 2 - 1);
    group.add(light);
  }

  group.userData.vehicleType = type;
  group.userData.vehicleLength = length;

  return group;
}

// Connected road junction system
function switchToConnectedRoad(vehicle, reachedEnd) {
  const endpoint = vehicle.curve.getPointAt(
    reachedEnd ? 1 : 0
  );

  let best = null;

  for (const road of roadNetwork) {
    if (road === vehicle.road) continue;

    const startDistance =
      road.curve.getPointAt(0).distanceTo(endpoint);

    const endDistance =
      road.curve.getPointAt(1).distanceTo(endpoint);

    if (
      startDistance <= 180 &&
      (!best || startDistance < best.distance)
    ) {
      best = {
        road,
        distance: startDistance,
        atStart: true
      };
    }

    if (
      endDistance <= 180 &&
      (!best || endDistance < best.distance)
    ) {
      best = {
        road,
        distance: endDistance,
        atStart: false
      };
    }
  }

  if (!best) return false;

  vehicle.road = best.road;
  vehicle.curve = best.road.curve;
  vehicle.curveLength = best.road.curveLength;
  vehicle.direction = best.atStart ? 1 : -1;
  vehicle.t = best.atStart ? 0.002 : 0.998;

  const laneWidth = best.road.width / best.road.laneCount;

  vehicle.laneOffset = Math.max(
    -best.road.width / 2 + laneWidth / 2,
    Math.min(
      best.road.width / 2 - laneWidth / 2,
      vehicle.laneOffset
    )
  );

  return true;
}

// Delete road traffic
export function removeTrafficFromRoad(roadGroup) {
  for (let i = activeVehicles.length - 1; i >= 0; i--) {
    const vehicle = activeVehicles[i];

    if (vehicle.road && vehicle.road.group === roadGroup) {
      vehicle.mesh.parent?.remove(vehicle.mesh);
      activeVehicles.splice(i, 1);
    }
  }

  const index = roadNetwork.findIndex(
    road => road.group === roadGroup
  );

  if (index !== -1) {
    roadNetwork.splice(index, 1);
  }
}

function startTrafficAnimation() {
  if (animationStarted) return;

  animationStarted = true;
  lastTime = performance.now();

  function animate(now) {
    const delta = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    for (const vehicle of activeVehicles) {
      vehicle.t +=
        (vehicle.speed * delta * vehicle.direction) /
        vehicle.curveLength;

      if (vehicle.direction > 0 && vehicle.t > 1) {
        if (!switchToConnectedRoad(vehicle, true)) {
          vehicle.t -= 1;
        }
      }

      if (vehicle.direction < 0 && vehicle.t < 0) {
        if (!switchToConnectedRoad(vehicle, false)) {
          vehicle.t += 1;
        }
      }

      const point = vehicle.curve.getPointAt(vehicle.t);
      const tangent = vehicle.curve.getTangentAt(vehicle.t).normalize();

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

      vehicle.mesh.position.set(position.x, 7, position.z);

      let angle = Math.atan2(tangent.x, tangent.z);

      if (vehicle.direction < 0) {
        angle += Math.PI;
      }

      vehicle.mesh.rotation.y = angle;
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
    laneCount
  };

  roadNetwork.push(road);

  const dividerWidth =
    trafficDirection === "both" && laneCount >= 2
      ? Math.min(5, width * 0.06)
      : 0;

  const usableWidth = width - dividerWidth - 4;
  const laneWidth = usableWidth / laneCount;

  const directionCount = trafficDirection === "both" ? 2 : 1;
  const lanesPerDirection = Math.ceil(laneCount / directionCount);

  for (let lane = 0; lane < laneCount; lane++) {
    const laneOffset =
      -width / 2 + (lane + 0.5) * laneWidth;

    const direction =
      trafficDirection === "both"
        ? (lane < lanesPerDirection ? 1 : -1)
        : 1;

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

      const startT = direction > 0
        ? (i + 0.5) / vehicleCount
        : 1 - (i + 0.5) / vehicleCount;

      const vehicle = {
        THREE,
        road,
        mesh,
        curve,
        curveLength,
        laneOffset,
        direction,
        speed: vehicleInfo.speed,
        t: startT
      };

      activeVehicles.push(vehicle);
      scene.add(mesh);
    }
  }

  startTrafficAnimation();

  console.log(
    "Traffic added to custom road:",
    activeVehicles.length,
    "vehicles"
  );
}


const activeVehicles = [];
const roadNetwork = [];

let animationStarted = false;
let lastTime = 0;
let spawnTimer = 0;

const SAFE_GAP = 110;
const FOLLOW_DISTANCE = 360;
const ENDPOINT_LIMIT = 350;
const LANE_TOLERANCE = 5;
const MAX_VEHICLES_PER_ROAD = 18;

// Pedestrian safety settings
const PEDESTRIAN_DETECTION_DISTANCE = 260;
const PEDESTRIAN_STOP_DISTANCE = 100;
const PEDESTRIAN_LANE_TOLERANCE = 55;

const VEHICLE_TYPES = [
  { type: "car", color: 0xe53935, speed: 210 },
  { type: "car", color: 0x1976d2, speed: 220 },
  { type: "car", color: 0xfbc02d, speed: 205 },
  { type: "bike", color: 0x222222, speed: 180 },
  { type: "scooter", color: 0xffffff, speed: 150 },
  { type: "auto", color: 0x168c45, speed: 145 },
  { type: "bus", color: 0xff9800, speed: 110 },
  { type: "truck", color: 0x607d8b, speed: 105 },
  { type: "tempo", color: 0x8e24aa, speed: 130 },
  { type: "cycle", color: 0xeeeeee, speed: 85 }
];

function makeMaterial(THREE, color) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75
  });
}

function makeVehicle(THREE, info) {
  const group = new THREE.Group();
  group.userData.kind = "vehicle";

  const bodyMat = makeMaterial(THREE, info.color);
  const darkMat = makeMaterial(THREE, 0x222222);
  const glassMat = makeMaterial(THREE, 0x9ed5e8);

  let length = 42;
  let width = 22;
  let height = 15;

  if (["bike", "scooter", "cycle"].includes(info.type)) {
    length = 35;
    width = 12;
    height = 12;
  } else if (info.type === "bus") {
    length = 75;
    width = 27;
    height = 35;
  } else if (["truck", "tractor"].includes(info.type)) {
    length = 70;
    width = 27;
    height = 30;
  } else if (["auto", "tempo"].includes(info.type)) {
    length = 42;
    width = 24;
    height = 23;
  }

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, length),
    bodyMat
  );

  body.position.y = height / 2 + 5;
  group.add(body);

  if (!["bike", "scooter", "cycle"].includes(info.type)) {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(
        width * 0.88,
        height * 0.75,
        length * 0.42
      ),
      glassMat
    );

    cabin.position.set(
      0,
      height + height * 0.32,
      -length * 0.08
    );

    group.add(cabin);
  }

  const radius =
    info.type === "bike" || info.type === "cycle" ? 5 : 7;

  for (const x of [-width / 2, width / 2]) {
    for (const z of [-length * 0.32, length * 0.32]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, 5, 12),
        darkMat
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, radius, z);
      group.add(wheel);
    }
  }

  group.userData.vehicleType = info.type;
  group.userData.vehicleLength = length;

  return group;
}

function laneData(width, laneCount, trafficDirection) {
  const dividerWidth =
    trafficDirection === "both" && laneCount >= 2
      ? Math.min(5, width * 0.06)
      : 0;

  const laneWidth = (width - dividerWidth - 4) / laneCount;
  const lanes = [];

  const directionCount = trafficDirection === "both" ? 2 : 1;

  const lanesPerDirection = Math.ceil(
    laneCount / directionCount
  );

  for (let i = 0; i < laneCount; i++) {
    lanes.push({
      offset: -width / 2 + (i + 0.5) * laneWidth,
      direction:
        trafficDirection === "both"
          ? (i < lanesPerDirection ? 1 : -1)
          : 1
    });
  }

  return lanes;
}

function roadEndpoint(road, end) {
  return road.curve.getPointAt(end === 0 ? 0 : 1);
}

function findConnection(road, end) {
  return road.connections.find(
    item => item.end === end
  ) || null;
}

function vehicleCountOnRoad(road) {
  return activeVehicles.filter(
    vehicle => vehicle.road === road
  ).length;
}

function addVehicle(THREE, scene, road, lane, startT = null) {
  const info = VEHICLE_TYPES[
    Math.floor(Math.random() * VEHICLE_TYPES.length)
  ];

  const mesh = makeVehicle(THREE, info);
  const direction = lane.direction;

  const t = startT !== null
    ? startT
    : direction > 0 ? 0.02 : 0.98;

  const vehicle = {
    THREE,
    scene,
    road,
    mesh,
    curve: road.curve,
    curveLength: road.curveLength,
    laneOffset: lane.offset,
    direction,
    speed: info.speed,
    currentSpeed: 0,
    targetSpeed: 0,
    t
  };

  activeVehicles.push(vehicle);
  scene.add(mesh);

  updateVehiclePosition(vehicle);

  return vehicle;
}

function updateVehiclePosition(vehicle) {
  const point = vehicle.curve.getPointAt(
    Math.max(0, Math.min(1, vehicle.t))
  );

  const tangent = vehicle.curve
    .getTangentAt(
      Math.max(0, Math.min(1, vehicle.t))
    )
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

    const difference = vehicle.direction > 0
      ? other.t - vehicle.t
      : vehicle.t - other.t;

    if (difference <= 0) continue;

    const distance = difference * vehicle.curveLength;

    if (distance < closestDistance) {
      closestDistance = distance;
      closest = other;
    }
  }

  return closest
    ? {
        vehicle: closest,
        distance: closestDistance
      }
    : null;
}

/*
 * Find a pedestrian ahead of the vehicle.
 * Pedestrians must have:
 * person.userData.kind = "pedestrian"
 */
function getPedestrianAheadDistance(vehicle) {
  const people = vehicle.scene.children.filter(
    object =>
      object.userData &&
      object.userData.kind === "pedestrian"
  );

  let closestAhead = Infinity;

  for (const person of people) {
    let nearestT = 0;
    let nearestDistance = Infinity;

    for (let i = 0; i <= 100; i++) {
      const t = i / 100;

      const point = vehicle.curve.getPointAt(t);

      const tangent = vehicle.curve
        .getTangentAt(t)
        .normalize();

      const side = new vehicle.THREE.Vector3()
        .crossVectors(
          tangent,
          new vehicle.THREE.Vector3(0, 1, 0)
        )
        .normalize();

      const lanePoint = point.clone().addScaledVector(
        side,
        vehicle.laneOffset
      );

      const distance = Math.hypot(
        person.position.x - lanePoint.x,
        person.position.z - lanePoint.z
      );

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestT = t;
      }
    }

    if (
      nearestDistance > PEDESTRIAN_LANE_TOLERANCE
    ) continue;

    const ahead = vehicle.direction > 0
      ? nearestT - vehicle.t
      : vehicle.t - nearestT;

    if (ahead < -0.01) continue;

    const distanceAhead =
      Math.max(0, ahead * vehicle.curveLength);

    closestAhead = Math.min(
      closestAhead,
      distanceAhead
    );
  }

  return closestAhead;
}

function getSafeSpeed(vehicle) {
  const pedestrianDistance =
    getPedestrianAheadDistance(vehicle);

  if (
    pedestrianDistance <
    PEDESTRIAN_DETECTION_DISTANCE
  ) {
    const availableDistance =
      pedestrianDistance - PEDESTRIAN_STOP_DISTANCE;

    if (availableDistance <= 0) {
      return 0;
    }

    return Math.min(
      vehicle.speed,
      availableDistance * 0.8
    );
  }

  const ahead = getVehicleAhead(vehicle);

  if (!ahead) return vehicle.speed;

  const ownLength =
    vehicle.mesh.userData.vehicleLength || 42;

  const leadLength =
    ahead.vehicle.mesh.userData.vehicleLength || 42;

  const minimumGap =
    SAFE_GAP + (ownLength + leadLength) / 2;

  const gap = ahead.distance;

  if (gap <= minimumGap) return 0;

  if (gap >= FOLLOW_DISTANCE) {
    return vehicle.speed;
  }

  const leaderSpeed =
    ahead.vehicle.currentSpeed || ahead.vehicle.speed;

  const ratio =
    (gap - minimumGap) /
    (FOLLOW_DISTANCE - minimumGap);

  return Math.min(
    vehicle.speed,
    leaderSpeed + ratio * 55
  );
}

// Transfer vehicle to the connected road.
function transferVehicle(vehicle, connection, extraDistance = 0) {
  const nextRoad = connection.road;
  const oldRoad = vehicle.road;

  if (!nextRoad || !roadNetwork.includes(nextRoad)) {
    return false;
  }

  const oldEnd = connection.fromEnd;
  const newEnd = connection.toEnd;

  const oldTangent = oldRoad.curve
    .getTangentAt(oldEnd === 0 ? 0 : 1)
    .normalize();

  const newTangent = nextRoad.curve
    .getTangentAt(newEnd === 0 ? 0 : 1)
    .normalize();

  const travelVector = oldTangent.clone()
    .multiplyScalar(vehicle.direction);

  const nextDirection = newTangent.dot(travelVector) >= 0
    ? (newEnd === 0 ? 1 : -1)
    : (newEnd === 0 ? -1 : 1);

  const nextLane = nextRoad.lanes.find(
    lane => lane.direction === nextDirection
  );

  if (!nextLane) return false;

  const newOffset = nextLane.offset;

  const blocked = activeVehicles.some(other => {
    if (
      other === vehicle ||
      other.road !== nextRoad
    ) return false;

    if (other.direction !== nextDirection) {
      return false;
    }

    if (
      Math.abs(other.laneOffset - newOffset) >
      LANE_TOLERANCE
    ) {
      return false;
    }

    const distance =
      Math.abs(
        other.t - (newEnd === 0 ? 0 : 1)
      ) * nextRoad.curveLength;

    return distance < SAFE_GAP + 100;
  });

  if (blocked) return false;

  vehicle.road = nextRoad;
  vehicle.curve = nextRoad.curve;
  vehicle.curveLength = nextRoad.curveLength;
  vehicle.direction = nextDirection;
  vehicle.laneOffset = newOffset;

  const progress = Math.max(
    0.002,
    extraDistance / nextRoad.curveLength
  );

  vehicle.t = newEnd === 0
    ? progress
    : 1 - progress;

  updateVehiclePosition(vehicle);

  return true;
}

function removeVehicle(vehicle) {
  vehicle.mesh.parent?.remove(vehicle.mesh);

  const index = activeVehicles.indexOf(vehicle);

  if (index !== -1) {
    activeVehicles.splice(index, 1);
  }
}

function updateVehicle(vehicle, delta) {
  const targetSpeed = getSafeSpeed(vehicle);

  const acceleration = 100;
  const braking = 350;

  const rate = targetSpeed < vehicle.currentSpeed
    ? braking
    : acceleration;

  const difference = targetSpeed - vehicle.currentSpeed;

  vehicle.currentSpeed +=
    Math.sign(difference) *
    Math.min(
      Math.abs(difference),
      rate * delta
    );

  // Movement is measured in world units.
  let movement = vehicle.currentSpeed * delta;

  // Prevent the vehicle from moving past a pedestrian.
  const pedestrianDistance =
    getPedestrianAheadDistance(vehicle);

  if (pedestrianDistance < Infinity) {
    const freeSpace = Math.max(
      0,
      pedestrianDistance - PEDESTRIAN_STOP_DISTANCE
    );

    movement = Math.min(
      movement,
      freeSpace
    );
  }

  // Existing vehicle-to-vehicle safety.
  const ahead = getVehicleAhead(vehicle);

  if (ahead) {
    const ownLength =
      vehicle.mesh.userData.vehicleLength || 42;

    const leadLength =
      ahead.vehicle.mesh.userData.vehicleLength || 42;

    const minGap =
      SAFE_GAP + (ownLength + leadLength) / 2;

    const freeSpace = Math.max(
      0,
      ahead.distance - minGap
    );

    movement = Math.min(
      movement,
      freeSpace
    );
  }

  const movementT = movement / vehicle.curveLength;

  const nextT =
    vehicle.t + movementT * vehicle.direction;

  if (nextT > 1 || nextT < 0) {
    const end = nextT > 1 ? 1 : 0;

    const connection = findConnection(
      vehicle.road,
      end
    );

    if (connection) {
      const extraDistance =
        Math.abs(nextT - end) * vehicle.curveLength;

      const transferred = transferVehicle(
        vehicle,
        {
          ...connection,
          fromEnd: end
        },
        extraDistance
      );

      if (transferred) return;

      // Wait at the joined endpoint if the next road is blocked.
      vehicle.t = end;
      vehicle.currentSpeed = 0;

      updateVehiclePosition(vehicle);
      return;
    }

    // No connected road at this endpoint.
    removeVehicle(vehicle);
    return;
  }

  vehicle.t = nextT;

  updateVehiclePosition(vehicle);
}

function spawnVehicles(road) {
  if (!road.THREE || !road.scene) return;

  if (
    vehicleCountOnRoad(road) >= MAX_VEHICLES_PER_ROAD
  ) return;

  for (const lane of road.lanes) {
    const count = activeVehicles.filter(vehicle =>
      vehicle.road === road &&
      vehicle.direction === lane.direction &&
      Math.abs(
        vehicle.laneOffset - lane.offset
      ) < LANE_TOLERANCE
    ).length;

    if (count >= 3) continue;

    const startT =
      lane.direction > 0 ? 0.02 : 0.98;

    const blocked = activeVehicles.some(vehicle => {
      if (vehicle.road !== road) return false;

      if (vehicle.direction !== lane.direction) {
        return false;
      }

      if (
        Math.abs(
          vehicle.laneOffset - lane.offset
        ) > LANE_TOLERANCE
      ) {
        return false;
      }

      return (
        Math.abs(vehicle.t - startT) *
        road.curveLength < 420
      );
    });

    if (!blocked) {
      addVehicle(
        road.THREE,
        road.scene,
        road,
        lane
      );
    }
  }
}

function updateAllVehicles(delta) {
  const snapshot = [...activeVehicles];

  snapshot.sort((a, b) => {
    if (
      a.road !== b.road ||
      a.direction !== b.direction ||
      Math.abs(
        a.laneOffset - b.laneOffset
      ) > LANE_TOLERANCE
    ) return 0;

    return a.direction > 0
      ? b.t - a.t
      : a.t - b.t;
  });

  for (const vehicle of snapshot) {
    if (activeVehicles.includes(vehicle)) {
      updateVehicle(vehicle, delta);
    }
  }

  spawnTimer += delta;

  if (spawnTimer >= 2.5) {
    spawnTimer = 0;

    for (const road of roadNetwork) {
      spawnVehicles(road);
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
    THREE,
    scene,
    group: roadGroup,
    curve,
    curveLength,
    width,
    laneCount,
    lanes: laneData(
      width,
      laneCount,
      trafficDirection
    ),
    connections: []
  };

  roadNetwork.push(road);

  for (const lane of road.lanes) {
    addVehicle(
      THREE,
      scene,
      road,
      lane
    );
  }

  startTrafficAnimation();

  console.log(
    "Traffic road added.",
    roadNetwork.length
  );
}

export function joinTrafficRoads(groupA, groupB) {
  const roadA = roadNetwork.find(
    road => road.group === groupA
  );

  const roadB = roadNetwork.find(
    road => road.group === groupB
  );

  if (!roadA || !roadB || roadA === roadB) {
    return {
      success: false,
      message: "Dono alag generated roads select karo."
    };
  }

  const options = [];

  for (const endA of [0, 1]) {
    for (const endB of [0, 1]) {
      const pointA = roadEndpoint(roadA, endA);
      const pointB = roadEndpoint(roadB, endB);

      options.push({
        endA,
        endB,
        pointA,
        pointB,
        distance: pointA.distanceTo(pointB)
      });
    }
  }

  options.sort(
    (a, b) => a.distance - b.distance
  );

  const best = options[0];

  if (best.distance > ENDPOINT_LIMIT) {
    return {
      success: false,
      message:
        "Road endpoints bahut door hain. Dono endpoints ko paas lao."
    };
  }

  if (
    findConnection(roadA, best.endA) ||
    findConnection(roadB, best.endB)
  ) {
    return {
      success: false,
      message:
        "Selected endpoint pehle se joined hai."
    };
  }

  roadA.connections.push({
    end: best.endA,
    road: roadB,
    toEnd: best.endB
  });

  roadB.connections.push({
    end: best.endB,
    road: roadA,
    toEnd: best.endA
  });

  return {
    success: true,
    message:
      "Roads connected. Traffic can move between them.",

    pointA: best.pointA.clone(),
    pointB: best.pointB.clone(),
    endA: best.endA,
    endB: best.endB
  };
}

export function removeTrafficFromRoad(roadGroup) {
  const road = roadNetwork.find(
    item => item.group === roadGroup
  );

  if (!road) return;

  for (const other of roadNetwork) {
    other.connections = other.connections.filter(
      connection => connection.road !== road
    );
  }

  for (const vehicle of [...activeVehicles]) {
    if (vehicle.road === road) {
      removeVehicle(vehicle);
    }
  }

  const index = roadNetwork.indexOf(road);

  if (index !== -1) {
    roadNetwork.splice(index, 1);
  }
}

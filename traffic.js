
const activeVehicles = [];
const roadNetwork = [];
const junctionNetwork = [];

let animationStarted = false;
let lastTime = 0;
let spawnTimer = 0;
let junctionCounter = 0;

const SAFE_GAP = 110;
const FOLLOW_DISTANCE = 360;
const LANE_TOLERANCE = 5;
const MAX_VEHICLES_PER_ROAD = 18;

const PEDESTRIAN_DETECTION_DISTANCE = 260;
const PEDESTRIAN_STOP_DISTANCE = 100;
const PEDESTRIAN_LANE_TOLERANCE = 55;

const JUNCTION_MATCH_DISTANCE = 220;
const JUNCTION_STOP_DISTANCE = 18;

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

function vehicleCountOnRoad(road) {
  return activeVehicles.filter(
    vehicle => vehicle.road === road
  ).length;
}

function clampT(t) {
  return Math.max(0, Math.min(1, t));
}

/*
 * Find the closest position on a road curve.
 * Returns normalized curve parameter t.
 */
function projectPointToRoad(road, point) {
  if (!point || !road || !road.curve) return null;

  let bestT = 0;
  let bestDistance = Infinity;

  const samples = 300;

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const curvePoint = road.curve.getPointAt(t);
    const distance = curvePoint.distanceTo(point);

    if (distance < bestDistance) {
      bestDistance = distance;
      bestT = t;
    }
  }

  // Refine the closest point around the best sample.
  let step = 1 / samples;

  for (let pass = 0; pass < 5; pass++) {
    const candidates = [
      clampT(bestT - step),
      bestT,
      clampT(bestT + step)
    ];

    for (const t of candidates) {
      const curvePoint = road.curve.getPointAt(t);
      const distance = curvePoint.distanceTo(point);

      if (distance < bestDistance) {
        bestDistance = distance;
        bestT = t;
      }
    }

    step /= 2;
  }

  return {
    t: bestT,
    point: road.curve.getPointAt(bestT),
    distance: bestDistance
  };
}

function getRoadByGroup(group) {
  return roadNetwork.find(road => road.group === group) || null;
}

function getJunctionForRoadAt(road, t, tolerance = JUNCTION_MATCH_DISTANCE) {
  let best = null;
  let bestDistance = Infinity;

  for (const junction of junctionNetwork) {
    const member = junction.members.find(
      item => item.road === road
    );

    if (!member) continue;

    const distance =
      Math.abs(member.t - t) * road.curveLength;

    if (distance <= tolerance && distance < bestDistance) {
      best = junction;
      bestDistance = distance;
    }
  }

  return best;
}

function getJunctionMember(junction, road) {
  return junction.members.find(
    item => item.road === road
  ) || null;
}

function addJunctionMember(junction, road, t) {
  if (!junction || !road) return false;

  const existing = getJunctionMember(junction, road);

  if (existing) {
    existing.t = t;
    return true;
  }

  junction.members.push({
    road,
    t: clampT(t)
  });

  road.junctions.push({
    junction,
    t: clampT(t)
  });

  return true;
}

function removeJunctionMember(junction, road) {
  junction.members = junction.members.filter(
    member => member.road !== road
  );

  road.junctions = road.junctions.filter(
    item => item.junction !== junction
  );

  if (junction.members.length < 2) {
    junctionNetwork.splice(
      junctionNetwork.indexOf(junction),
      1
    );

    for (const member of junction.members) {
      member.road.junctions =
        member.road.junctions.filter(
          item => item.junction !== junction
        );
    }
  }
}

function createJunction(point) {
  const junction = {
    id: `junction-${++junctionCounter}`,
    point: point.clone(),
    members: []
  };

  junctionNetwork.push(junction);

  return junction;
}

/*
 * Add two roads to a shared junction.
 *
 * pointA and pointB are THREE.Vector3 positions clicked
 * on the respective road surfaces.
 *
 * Existing two-argument calls are also supported.
 */
export function joinTrafficRoads(
  groupA,
  groupB,
  pointA = null,
  pointB = null,
  existingJunctionId = null
) {
  const roadA = getRoadByGroup(groupA);
  const roadB = getRoadByGroup(groupB);

  if (!roadA || !roadB || roadA === roadB) {
    return {
      success: false,
      message: "Dono alag generated roads select karo."
    };
  }

  let projectedA;
  let projectedB;

  if (pointA && pointB) {
    projectedA = projectPointToRoad(roadA, pointA);
    projectedB = projectPointToRoad(roadB, pointB);
  } else {
    // Backward compatibility: old endpoint-based call.
    const options = [];

    for (const tA of [0, 1]) {
      for (const tB of [0, 1]) {
        const a = roadA.curve.getPointAt(tA);
        const b = roadB.curve.getPointAt(tB);

        options.push({
          tA,
          tB,
          pointA: a,
          pointB: b,
          distance: a.distanceTo(b)
        });
      }
    }

    options.sort((a, b) => a.distance - b.distance);

    projectedA = {
      t: options[0].tA,
      point: options[0].pointA
    };

    projectedB = {
      t: options[0].tB,
      point: options[0].pointB
    };
  }

  if (!projectedA || !projectedB) {
    return {
      success: false,
      message: "Road par clicked point locate nahi hua."
    };
  }

  const tA = clampT(projectedA.t);
  const tB = clampT(projectedB.t);

  const actualA = roadA.curve.getPointAt(tA);
  const actualB = roadB.curve.getPointAt(tB);

  const junctionPoint = actualA.clone().add(actualB).multiplyScalar(0.5);

  let junction = null;

  if (existingJunctionId) {
    junction = junctionNetwork.find(
      item => item.id === existingJunctionId
    ) || null;
  }

  // Reuse a junction already located near either clicked point.
  if (!junction) {
    junction =
      getJunctionForRoadAt(roadA, tA) ||
      getJunctionForRoadAt(roadB, tB);
  }

  if (!junction) {
    junction = createJunction(junctionPoint);
  }

  const memberA = getJunctionMember(junction, roadA);
  const memberB = getJunctionMember(junction, roadB);

  if (memberA && memberB) {
    return {
      success: false,
      message: "Ye dono roads is junction se pehle hi connected hain."
    };
  }

  addJunctionMember(junction, roadA, tA);
  addJunctionMember(junction, roadB, tB);

  junction.point.copy(junctionPoint);

  return {
    success: true,
    message: "Roads junction se connect ho gaye.",
    junctionId: junction.id,
    pointA: actualA.clone(),
    pointB: actualB.clone(),
    point: junctionPoint.clone(),
    tA,
    tB
  };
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
  const t = clampT(vehicle.t);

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

    if (availableDistance <= 0) return 0;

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

  if (ahead.distance <= minimumGap) return 0;

  if (ahead.distance >= FOLLOW_DISTANCE) {
    return vehicle.speed;
  }

  const leaderSpeed =
    ahead.vehicle.currentSpeed || ahead.vehicle.speed;

  const ratio =
    (ahead.distance - minimumGap) /
    (FOLLOW_DISTANCE - minimumGap);

  return Math.min(
    vehicle.speed,
    leaderSpeed + ratio * 55
  );
}

function getNextJunction(vehicle) {
  let closest = null;
  let closestDistance = Infinity;

  for (const item of vehicle.road.junctions) {
    const distanceT = vehicle.direction > 0
      ? item.t - vehicle.t
      : vehicle.t - item.t;

    if (distanceT < -0.0001) continue;

    const distance = Math.max(
      0,
      distanceT * vehicle.curveLength
    );

    if (distance < closestDistance) {
      closestDistance = distance;
      closest = {
        junction: item.junction,
        t: item.t,
        distance
      };
    }
  }

  return closest;
}

function isLaneBlockedAt(road, lane, t, vehicle) {
  return activeVehicles.some(other => {
    if (other === vehicle || other.road !== road) {
      return false;
    }

    if (other.direction !== lane.direction) {
      return false;
    }

    if (
      Math.abs(other.laneOffset - lane.offset) >
      LANE_TOLERANCE
    ) {
      return false;
    }

    return (
      Math.abs(other.t - t) * road.curveLength <
      SAFE_GAP + 100
    );
  });
}

/*
 * Select a connected road and lane based on direction.
 * Roads are ranked by how smoothly their direction follows
 * the vehicle's current travel direction.
 */
function chooseJunctionExit(vehicle, junction) {
  const sourceTangent = vehicle.curve
    .getTangentAt(vehicle.t)
    .normalize();

  const travelVector = sourceTangent
    .clone()
    .multiplyScalar(vehicle.direction);

  const candidates = [];

  for (const member of junction.members) {
    const nextRoad = member.road;

    if (
      nextRoad === vehicle.road ||
      !roadNetwork.includes(nextRoad)
    ) {
      continue;
    }

    const tangent = nextRoad.curve
      .getTangentAt(member.t)
      .normalize();

    for (const lane of nextRoad.lanes) {
      const nextTravel = tangent
        .clone()
        .multiplyScalar(lane.direction);

      const score = travelVector.dot(nextTravel);

      candidates.push({
        road: nextRoad,
        t: member.t,
        lane,
        score
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  for (const candidate of candidates) {
    if (isLaneBlockedAt(
      candidate.road,
      candidate.lane,
      candidate.t,
      vehicle
    )) {
      continue;
    }

    return candidate;
  }

  return null;
}

function transferAtJunction(vehicle, junction, extraDistance = 0) {
  const exit = chooseJunctionExit(vehicle, junction);

  if (!exit) return false;

  const nextRoad = exit.road;
  const nextLane = exit.lane;

  vehicle.road = nextRoad;
  vehicle.curve = nextRoad.curve;
  vehicle.curveLength = nextRoad.curveLength;
  vehicle.direction = nextLane.direction;
  vehicle.laneOffset = nextLane.offset;

  vehicle.t = clampT(
    exit.t +
    vehicle.direction *
    (extraDistance / nextRoad.curveLength)
  );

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

  let movement = vehicle.currentSpeed * delta;

  const pedestrianDistance =
    getPedestrianAheadDistance(vehicle);

  if (pedestrianDistance < Infinity) {
    const freeSpace = Math.max(
      0,
      pedestrianDistance - PEDESTRIAN_STOP_DISTANCE
    );

    movement = Math.min(movement, freeSpace);
  }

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

    movement = Math.min(movement, freeSpace);
  }

  const nextJunction = getNextJunction(vehicle);

  // Junction is reached before the end of the road.
  if (
    nextJunction &&
    movement >= Math.max(
      0,
      nextJunction.distance - JUNCTION_STOP_DISTANCE
    )
  ) {
    const available = Math.max(
      0,
      nextJunction.distance - JUNCTION_STOP_DISTANCE
    );

    if (movement < nextJunction.distance + 1) {
      movement = available;
    }

    const reached =
      nextJunction.distance <= JUNCTION_STOP_DISTANCE + movement;

    if (reached) {
      const extraDistance = Math.max(
        0,
        movement - nextJunction.distance
      );

      const transferred = transferAtJunction(
        vehicle,
        nextJunction.junction,
        extraDistance
      );

      if (transferred) return;

      // Wait before the junction if no exit lane is available.
      vehicle.t = clampT(
        nextJunction.t -
        vehicle.direction *
        (JUNCTION_STOP_DISTANCE / vehicle.curveLength)
      );

      vehicle.currentSpeed = 0;
      updateVehiclePosition(vehicle);
      return;
    }
  }

  const movementT = movement / vehicle.curveLength;

  const nextT =
    vehicle.t + movementT * vehicle.direction;

  if (nextT > 1 || nextT < 0) {
    const end = nextT > 1 ? 1 : 0;

    // No junction at this road end: remove the vehicle.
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
    junctions: []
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

export function removeTrafficFromRoad(roadGroup) {
  const road = getRoadByGroup(roadGroup);

  if (!road) return;

  // Remove this road from every junction.
  for (const junction of [...junctionNetwork]) {
    if (getJunctionMember(junction, road)) {
      removeJunctionMember(junction, road);
    }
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

/*
 * Save-friendly junction information.
 * Each junction contains all its connected roads and t positions.
 */
export function getTrafficJunctionData() {
  return junctionNetwork.map(junction => ({
    id: junction.id,
    members: junction.members.map(member => ({
      roadIndex: roadNetwork.indexOf(member.road),
      t: member.t
    }))
  }));
}

/*
 * Recreate a junction from saved road indices and t values.
 * Call after all roads have been recreated.
 */
export function restoreTrafficJunction(data) {
  if (
    !data ||
    !Array.isArray(data.members) ||
    data.members.length < 2
  ) {
    return false;
  }

  const validMembers = data.members
    .map(member => ({
      road: roadNetwork[member.roadIndex],
      t: clampT(Number(member.t))
    }))
    .filter(member => member.road);

  if (validMembers.length < 2) return false;

  const first = validMembers[0];
  const point = first.road.curve.getPointAt(first.t);

  const junction = {
    id: data.id || `junction-${++junctionCounter}`,
    point: point.clone(),
    members: []
  };

  junctionNetwork.push(junction);

  for (const member of validMembers) {
    addJunctionMember(
      junction,
      member.road,
      member.t
    );
  }

  return true;
}

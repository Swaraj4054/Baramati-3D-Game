
const activeVehicles = [];
let animationStarted = false;
let previousTime = 0;

const vehicleTypes = [
  "car", "car", "bike", "scooter",
  "auto", "bus", "truck", "tempo",
  "tractor", "cycle", "ambulance", "police",
  "fire", "schoolbus"
];

const carColors = [
  0xe53935, 0xffffff, 0x1565c0,
  0x222222, 0xffc107, 0x2e7d32,
  0xeeeeee, 0x7b1fa2
];

function makeMaterial(THREE, color, metalness = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75,
    metalness
  });
}

function addPart(THREE, group, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addWheels(THREE, group, width, length, radius = 9) {
  const wheelMaterial = makeMaterial(THREE, 0x171717);

  const positions = [
    [-width / 2, radius, -length * 0.3],
    [width / 2, radius, -length * 0.3],
    [-width / 2, radius, length * 0.3],
    [width / 2, radius, length * 0.3]
  ];

  positions.forEach(([x, y, z]) => {
    const wheel = addPart(
      THREE,
      group,
      new THREE.CylinderGeometry(radius, radius, 7, 12),
      wheelMaterial,
      x, y, z
    );

    wheel.rotation.z = Math.PI / 2;
  });
}

function buildVehicle(THREE, type) {
  const group = new THREE.Group();

  const color = carColors[
    Math.floor(Math.random() * carColors.length)
  ];

  const bodyMaterial = makeMaterial(THREE, color);
  const glassMaterial = makeMaterial(THREE, 0x9ed4e8, 0.15);
  const black = makeMaterial(THREE, 0x171717);
  const white = makeMaterial(THREE, 0xffffff);
  const red = makeMaterial(THREE, 0xe00000);
  const yellow = makeMaterial(THREE, 0xffd600);

  const isLarge = [
    "bus", "schoolbus", "truck", "fire"
  ].includes(type);

  const isBike = [
    "bike", "scooter", "cycle"
  ].includes(type);

  const isAuto = type === "auto";
  const isTractor = type === "tractor";
  const isAmbulance = type === "ambulance";
  const isPolice = type === "police";

  let length = 65;
  let width = 30;
  let speed = 95;

  if (isBike) {
    length = 38;
    width = 17;
    speed = 105;
  }

  if (isAuto) {
    length = 43;
    width = 27;
    speed = 85;
  }

  if (isLarge) {
    length = type === "bus" || type === "schoolbus" ? 115 : 105;
    width = 38;
    speed = 65;
  }

  if (isTractor) {
    length = 85;
    width = 34;
    speed = 55;
  }

  if (type === "tempo") {
    length = 75;
    width = 32;
    speed = 75;
  }

  if (type === "cycle") {
    speed = 55;
  }

  // CAR / BUS / TRUCK / TEMPO BODY
  if (!isBike && !isAuto && !isTractor) {
    const bodyHeight = isLarge ? 38 : 24;

    addPart(
      THREE, group,
      new THREE.BoxGeometry(width, bodyHeight, length),
      isAmbulance || isPolice ? white : bodyMaterial,
      0, bodyHeight / 2 + 9, 0
    );

    const cabinLength = isLarge ? length * 0.48 : length * 0.48;

    addPart(
      THREE, group,
      new THREE.BoxGeometry(width * 0.83, bodyHeight * 0.8, cabinLength),
      glassMaterial,
      0, bodyHeight + 9, -length * 0.08
    );

    if (type === "truck" || type === "tempo") {
      addPart(
        THREE, group,
        new THREE.BoxGeometry(width * 0.95, 34, length * 0.5),
        bodyMaterial,
        0, 26, length * 0.23
      );
    }

    if (type === "bus" || type === "schoolbus") {
      for (let i = 0; i < 5; i++) {
        const window = addPart(
          THREE, group,
          new THREE.BoxGeometry(1, 16, 13),
          glassMaterial,
          width / 2 + 0.5,
          32,
          -length * 0.35 + i * 16
        );
        window.rotation.y = Math.PI / 2;
      }
    }

    addWheels(
      THREE,
      group,
      width * 0.88,
      length * 0.9,
      isLarge ? 12 : 9
    );

  } else if (isBike || isAuto) {
    // TWO-WHEELER / AUTO
    if (isBike) {
      addPart(
        THREE, group,
        new THREE.BoxGeometry(10, 12, 27),
        bodyMaterial,
        0, 19, 0
      );

      addPart(
        THREE, group,
        new THREE.BoxGeometry(15, 8, 13),
        black,
        0, 29, -2
      );

      [-16, 16].forEach(z => {
        const wheel = addPart(
          THREE, group,
          new THREE.CylinderGeometry(8, 8, 5, 14),
          black,
          0, 8, z
        );
        wheel.rotation.z = Math.PI / 2;
      });

      addPart(
        THREE, group,
        new THREE.BoxGeometry(19, 3, 3),
        black,
        0, 30, -13
      );

    } else {
      addPart(
        THREE, group,
        new THREE.BoxGeometry(width, 27, length),
        0x168c45 === color ? bodyMaterial : makeMaterial(THREE, 0x168c45),
        0, 25, 0
      );

      addPart(
        THREE, group,
        new THREE.BoxGeometry(width * 0.8, 23, 24),
        glassMaterial,
        0, 48, -9
      );

      addWheels(THREE, group, width, length, 8);
    }
  }

  // TRACTOR
  if (isTractor) {
    addPart(
      THREE, group,
      new THREE.BoxGeometry(30, 28, 45),
      makeMaterial(THREE, 0x278b35),
      0, 25, 0
    );

    addPart(
      THREE, group,
      new THREE.BoxGeometry(26, 25, 24),
      glassMaterial,
      0, 50, -10
    );

    [-1, 1].forEach(side => {
      const rear = addPart(
        THREE, group,
        new THREE.CylinderGeometry(16, 16, 9, 14),
        black,
        side * 19, 16, 17
      );
      rear.rotation.z = Math.PI / 2;

      const front = addPart(
        THREE, group,
        new THREE.CylinderGeometry(10, 10, 8, 12),
        black,
        side * 18, 10, -24
      );
      front.rotation.z = Math.PI / 2;
    });
  }

  // EMERGENCY LIGHTS
  if (isAmbulance || isPolice || type === "fire") {
    const lightColor = isPolice ? 0x1565ff : 0xe53935;

    addPart(
      THREE, group,
      new THREE.BoxGeometry(22, 7, 9),
      makeMaterial(THREE, lightColor, 0.1),
      0, 55, -5
    );
  }

  // HEADLIGHTS
  addPart(
    THREE, group,
    new THREE.BoxGeometry(9, 5, 2),
    white,
    -width * 0.3, 18, length / 2
  );

  addPart(
    THREE, group,
    new THREE.BoxGeometry(9, 5, 2),
    white,
    width * 0.3, 18, length / 2
  );

  // TAIL LIGHTS
  addPart(
    THREE, group,
    new THREE.BoxGeometry(8, 5, 2),
    red,
    -width * 0.3, 18, -length / 2
  );

  addPart(
    THREE, group,
    new THREE.BoxGeometry(8, 5, 2),
    red,
    width * 0.3, 18, -length / 2
  );

  group.userData.vehicleType = type;
  group.userData.vehicleLength = length;
  group.userData.vehicleWidth = width;

  return { group, length, width, speed };
}

function startTrafficAnimation() {
  if (animationStarted) return;

  animationStarted = true;

  function animate(time) {
    requestAnimationFrame(animate);

    if (!previousTime) previousTime = time;

    const delta = Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;

    for (const vehicle of activeVehicles) {
      vehicle.t +=
        vehicle.direction *
        vehicle.speed *
        delta /
        vehicle.curveLength;

      if (vehicle.t > 1) vehicle.t -= 1;
      if (vehicle.t < 0) vehicle.t += 1;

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

      vehicle.group.position.set(
        position.x,
        7,
        position.z
      );

      vehicle.group.rotation.y =
        Math.atan2(tangent.x, tangent.z) +
        (vehicle.direction < 0 ? Math.PI : 0);
    }
  }

  requestAnimationFrame(animate);
}

export function addTrafficToRoad(
  THREE,
  scene,
  curve,
  width,
  laneCount,
  trafficDirection
) {
  const curveLength = curve.getLength();

  if (curveLength < 100) return;

  const dividerWidth = Math.min(5, width * 0.06);
  const usableWidth = width - dividerWidth - 4;
  const laneWidth = usableWidth / laneCount;

  const directionCount = trafficDirection === "both" ? 2 : 1;
  const lanesPerDirection = Math.ceil(laneCount / directionCount);

  const laneTypes = [
    "car", "bike", "scooter", "auto",
    "car", "tempo", "bus", "truck",
    "tractor", "cycle", "ambulance",
    "police", "fire", "schoolbus"
  ];

  for (let lane = 0; lane < laneCount; lane++) {
    const laneOffset =
      -width / 2 + (lane + 0.5) * laneWidth;

    const direction = trafficDirection === "both"
      ? (lane < lanesPerDirection ? 1 : -1)
      : 1;

    const vehicleCount = Math.max(
      1,
      Math.min(4, Math.floor(curveLength / 450))
    );

    for (let i = 0; i < vehicleCount; i++) {
      const type = laneTypes[
        (lane * 3 + i * 5) % laneTypes.length
      ];

      const vehicleData = buildVehicle(THREE, type);

      const group = vehicleData.group;

      // Keep vehicles within their lane.
      const maxOffset = Math.max(
        0,
        laneWidth / 2 - vehicleData.width / 2 - 3
      );

      const safeOffset = THREE.MathUtils.clamp(
        0,
        -maxOffset,
        maxOffset
      );

      scene.add(group);

      activeVehicles.push({
        THREE,
        group,
        curve,
        curveLength,
        laneOffset: laneOffset + safeOffset,
        direction,
        speed: vehicleData.speed,
        t: (i + 1) / (vehicleCount + 1)
      });
    }
  }

  startTrafficAnimation();
}

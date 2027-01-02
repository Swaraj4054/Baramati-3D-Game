import {
  addTrafficToRoad,
  removeTrafficFromRoad,
  joinTrafficRoads,
  getTrafficJunctionData,
  restoreTrafficJunction
} from "./traffic.js";

export function setupEditor(THREE, scene, camera, renderer) {
  const status = document.getElementById("status");
  const command = document.getElementById("command");
  const objectType = document.getElementById("objectType");
  const selectedLabel = document.getElementById("selected");
  const canvas = renderer.domElement;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -4);

  const objects = [];
  const generatedRoads = [];
  const roadJoins = [];
  let selectedRoad = null;
  let roadsToJoin = [];

  let selected = null;
  let placing = false;
  let dragging = null;
  let dragStartSnapshot = null;
  let dragMoved = false;
  let downX = 0;
  let downY = 0;

  let undoStack = [];
  let redoStack = [];

  let roadMode = false;
  let roadPoints = [];
  let roadMarkers = [];

  let panning = false;
  let panPointerId = null;
  let panLastX = 0;
  let panLastY = 0;

  const panPlane = new THREE.Plane(
    new THREE.Vector3(0, 1, 0), 0
  );

  const panStartPoint = new THREE.Vector3();
  const panCurrentPoint = new THREE.Vector3();
  const panCameraTarget = new THREE.Vector3();

  const roadInfo = document.getElementById("roadInfo");

  function say(message) {
    if (status) status.textContent = message;
  }

  function updateRoadInfo() {
    if (roadInfo) {
      roadInfo.textContent = "Road Points: " + roadPoints.length;
    }
  }

  function snapshotObjects() {
    return objects.map(item => ({
      type: item.userData.kind,
      position: item.position.toArray(),
      rotation: item.rotation.y,
      scale: item.scale.toArray()
    }));
  }

  function saveHistory(snapshot = snapshotObjects()) {
    undoStack.push(snapshot);
    if (undoStack.length > 30) undoStack.shift();
    redoStack = [];
  }

  function makeObject(type, position) {
    const group = new THREE.Group();
    group.userData.kind = type;

    const colors = {
      building: 0x9b9b9b,
      house: 0xe6b66a,
      hospital: 0xffffff,
      shop: 0x4b9bd0,
      tree: 0x258447,
      light: 0xf5d76e
    };

    if (type === "tree") {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(12, 16, 65, 8),
        new THREE.MeshStandardMaterial({ color: 0x76502e })
      );
      trunk.position.y = 32;
      group.add(trunk);

      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(48, 12, 10),
        new THREE.MeshStandardMaterial({ color: colors.tree })
      );
      leaves.position.y = 95;
      group.add(leaves);

    } else if (type === "light") {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 7, 120, 8),
        new THREE.MeshStandardMaterial({ color: 0x333333 })
      );
      pole.position.y = 60;
      group.add(pole);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(14, 10, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffee99,
          emissive: 0x665522
        })
      );
      bulb.position.set(0, 125, 0);
      group.add(bulb);

    } else {
      const height = type === "hospital" ? 220 : 130;
      const width = type === "shop" ? 110 : 150;

      const building = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 120),
        new THREE.MeshStandardMaterial({
          color: colors[type] || colors.building
        })
      );

      building.position.y = height / 2;
      group.add(building);

      if (type === "hospital") {
        const crossV = new THREE.Mesh(
          new THREE.BoxGeometry(18, 65, 5),
          new THREE.MeshBasicMaterial({ color: 0xe53935 })
        );
        crossV.position.set(0, height * 0.72, 62);
        group.add(crossV);

        const crossH = new THREE.Mesh(
          new THREE.BoxGeometry(55, 18, 5),
          new THREE.MeshBasicMaterial({ color: 0xe53935 })
        );
        crossH.position.set(0, height * 0.72, 62);
        group.add(crossH);
      }
    }

    group.position.copy(position);
    scene.add(group);
    objects.push(group);

    return group;
  }

  function selectObject(obj) {
    selected = obj;

    if (selectedLabel) {
      selectedLabel.textContent =
        "Selected: " +
        (obj ? obj.userData.kind : selectedRoad ? "Road" : "Nothing");
    }
  }

  function getGroundPoint(event) {
    const rect = canvas.getBoundingClientRect();

    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const point = new THREE.Vector3();

    if (raycaster.ray.intersectPlane(ground, point)) {
      return point;
    }

    return null;
  }

  function getPanPoint(event) {
    const rect = canvas.getBoundingClientRect();

    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const point = new THREE.Vector3();

    if (raycaster.ray.intersectPlane(panPlane, point)) {
      return point;
    }

    return null;
  }

  function stopPan(event) {
    if (!panning) return;

    panning = false;

    if (
      panPointerId !== null &&
      canvas.hasPointerCapture(panPointerId)
    ) {
      canvas.releasePointerCapture(panPointerId);
    }

    panPointerId = null;
  }

  function clearRoadMarkers() {
    roadMarkers.forEach(marker => {
      scene.remove(marker);
      marker.geometry.dispose();
      marker.material.dispose();
    });

    roadMarkers = [];
  }

  function addRoadPoint(point) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(18, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x00ff88 })
    );

    marker.position.set(point.x, 18, point.z);
    scene.add(marker);
    roadMarkers.push(marker);

    roadPoints.push(new THREE.Vector3(point.x, 5, point.z));

    updateRoadInfo();
    say("Road point " + roadPoints.length + " added.");
  }

  function undoRoadPoint() {
    if (!roadPoints.length) {
      say("No road point to undo.");
      return;
    }

    roadPoints.pop();

    const marker = roadMarkers.pop();

    if (marker) {
      scene.remove(marker);
      marker.geometry.dispose();
      marker.material.dispose();
    }

    updateRoadInfo();
    say("Last road point removed.");
  }
    function cancelRoad() {
    roadMode = false;
    roadPoints = [];
    clearRoadMarkers();
    updateRoadInfo();
    say("Road cancelled.");
  }

  function createRoadCurve(points) {
    return new THREE.CatmullRomCurve3(
      points,
      false,
      "centripetal"
    );
  }

  function createRoadGeometry(curve, width) {
    const divisions = Math.max(80, roadPoints.length * 40);
    const vertices = [];
    const indices = [];

    for (let i = 0; i <= divisions; i++) {
      const t = i / divisions;
      const center = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();

      const side = new THREE.Vector3()
        .crossVectors(tangent, new THREE.Vector3(0, 1, 0))
        .normalize();

      const half = width / 2;

      vertices.push(
        center.x + side.x * half, 6, center.z + side.z * half,
        center.x - side.x * half, 6, center.z - side.z * half
      );

      if (i < divisions) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2);
        indices.push(a + 1, a + 3, a + 2);
      }
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3)
    );

    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    return geometry;
  }

  function createRoadStrip(
    curve, offset, stripWidth, start, end, color, height = 7
  ) {
    const divisions = Math.max(80, roadPoints.length * 40);
    const vertices = [];
    const indices = [];

    const first = Math.floor(start * divisions);
    const last = Math.ceil(end * divisions);

    for (let i = first; i <= last; i++) {
      const t = i / divisions;
      const center = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();

      const side = new THREE.Vector3()
        .crossVectors(tangent, new THREE.Vector3(0, 1, 0))
        .normalize();

      const middle = center.clone().addScaledVector(side, offset);
      const half = stripWidth / 2;

      vertices.push(
        middle.x + side.x * half, height, middle.z + side.z * half,
        middle.x - side.x * half, height, middle.z - side.z * half
      );

      if (i < last) {
        const a = (i - first) * 2;
        indices.push(a, a + 1, a + 2);
        indices.push(a + 1, a + 3, a + 2);
      }
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3)
    );

    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const strip = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    strip.userData.kind = "roadMarking";
    return strip;
  }

  function createCentreDivider(curve, width) {
    const dividerWidth = Math.min(5, width * 0.06);
    const dividerHeight = 10;

    const group = new THREE.Group();

    const base = createRoadStrip(
      curve, 0, dividerWidth, 0, 1, 0xb8b8b8, 8
    );

    base.material = new THREE.MeshStandardMaterial({
      color: 0xb8b8b8,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide
    });

    base.userData.kind = "roadDivider";
    group.add(base);

    const top = createRoadStrip(
      curve, 0, dividerWidth * 0.65, 0, 1, 0xe3e3e3,
      8 + dividerHeight
    );

    group.add(top);

    const dashCount = Math.max(8, roadPoints.length * 8);

    for (let i = 0; i < dashCount; i++) {
      const start = i / dashCount;
      const end = Math.min(start + 0.5 / dashCount, 1);

      group.add(
        createRoadStrip(
          curve, 0, dividerWidth * 0.8,
          start, end, 0xf4c542, 8 + dividerHeight + 0.5
        )
      );
    }

    return group;
  }

  function createDirectionArrow(curve, t, offset, direction) {
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const side = new THREE.Vector3()
      .crossVectors(tangent, new THREE.Vector3(0, 1, 0))
      .normalize();

    const arrowLength = 22;
    const arrowWidth = 12;

    const group = new THREE.Group();

    const shaft = createRoadStrip(
      curve, offset, 2.5,
      Math.max(0, t - 0.025),
      Math.min(1, t + 0.025),
      0xf4f0dc, 8
    );

    group.add(shaft);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, arrowLength / 2);
    arrowShape.lineTo(arrowWidth / 2, -arrowLength / 2);
    arrowShape.lineTo(0, -arrowLength / 4);
    arrowShape.lineTo(-arrowWidth / 2, -arrowLength / 2);
    arrowShape.closePath();

    const arrowGeometry = new THREE.ShapeGeometry(arrowShape);

    const arrow = new THREE.Mesh(
      arrowGeometry,
      new THREE.MeshBasicMaterial({
        color: 0xf4f0dc,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    arrow.rotation.x = -Math.PI / 2;
    arrow.rotation.y = Math.atan2(tangent.x, tangent.z);

    if (direction < 0) {
      arrow.rotation.y += Math.PI;
    }

    const arrowPosition = center.clone()
      .addScaledVector(side, offset);

    arrow.position.set(arrowPosition.x, 8.5, arrowPosition.z);

    group.add(arrow);
    return group;
  }

  
function makeJoinSurface(roadA, roadB, joinInfo) {
  const junctionData = getTrafficJunctionData();

  const savedJunction = junctionData.find(
    item => item.id === joinInfo.junctionId
  );

  let members = [];

  if (savedJunction) {
    members = savedJunction.members
      .map(member => {
        const road = generatedRoads[member.roadIndex];
        if (!road) return null;

        const points = road.userData.roadPoints.map(
          p => new THREE.Vector3(...p)
        );

        const curve = createRoadCurve(points);
        const t = Math.max(0, Math.min(1, member.t));

        const center = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();

        const side = new THREE.Vector3()
          .crossVectors(tangent, new THREE.Vector3(0, 1, 0))
          .normalize();

        const halfWidth = road.userData.roadSettings.width / 2;

        return {
          left: center.clone().addScaledVector(side, halfWidth),
          right: center.clone().addScaledVector(side, -halfWidth),
          center
        };
      })
      .filter(Boolean);
  }

  if (members.length < 2) {
    return null;
  }

  // Junction ka common center
  const center = new THREE.Vector3();

  for (const member of members) {
    center.add(member.center);
  }

  center.divideScalar(members.length);
  center.y = 6.2;

  // Har road ke dono edges collect karo
  const boundary = [];

  for (const member of members) {
    for (const point of [member.left, member.right]) {
      point.y = 6.2;

      boundary.push({
        point,
        angle: Math.atan2(
          point.z - center.z,
          point.x - center.x
        )
      });
    }
  }

  // Boundary ko clockwise order mein arrange karo
  boundary.sort((a, b) => a.angle - b.angle);

  const vertices = [
    center.x, center.y, center.z
  ];

  for (const item of boundary) {
    vertices.push(
      item.point.x,
      item.point.y,
      item.point.z
    );
  }

  const indices = [];

  for (let i = 0; i < boundary.length; i++) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % boundary.length);

    indices.push(0, a, b);
  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3)
  );

  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Purana surface replace karo
  if (joinInfo.junctionId) {
    for (let i = roadJoins.length - 1; i >= 0; i--) {
      const old = roadJoins[i];

      if (old.junctionId === joinInfo.junctionId) {
        old.surface.parent?.remove(old.surface);
        old.surface.geometry.dispose();
        roadJoins.splice(i, 1);
      }
    }
  }

  const surface = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x292d32,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide
    })
  );

  surface.userData.kind = "roadJoinSurface";
  scene.add(surface);

  roadJoins.push({
    roadA,
    roadB,
    junctionId: joinInfo.junctionId,
    surface
  });

  return surface;
}

  function joinSelectedRoads() {
    if (roadsToJoin.length !== 2) {
      say("Join karne ke liye Ctrl + Click se exactly 2 roads select karo.");
      return;
    }

   const [pickA, pickB] = roadsToJoin;

const roadA = pickA.road;
const roadB = pickB.road;

const result = joinTrafficRoads(
  roadA,
  roadB,
  pickA.point,
  pickB.point
);

    if (!result.success) {
      say(result.message);
      return;
    }

    makeJoinSurface(roadA, roadB, result);
    saveMap();

    roadsToJoin = [];
    selectedRoad = roadB;
    say("Roads joined. Beech ka gap road level par fill kar diya.");
    updateJoinButtonLabel();
  }

   function updateFloatingJoinButton(road) {
    if (!road) {
      roadJoinFloatingButton.style.display = "none";
      return;
    }

    const points = road.userData.roadPoints.map(
      p => new THREE.Vector3(...p)
    );

    const center = createRoadCurve(points).getPointAt(0.5);
    center.y = 30;

    camera.updateMatrixWorld();

    const screenPosition = center.clone().project(camera);

    if (
      screenPosition.z < -1 ||
      screenPosition.z > 1 ||
      screenPosition.x < -1 ||
      screenPosition.x > 1 ||
      screenPosition.y < -1 ||
      screenPosition.y > 1
    ) {
      roadJoinFloatingButton.style.display = "none";
      return;
    }

    const rect = canvas.getBoundingClientRect();

    const x = rect.left +
      (screenPosition.x * 0.5 + 0.5) * rect.width;

    const y = rect.top +
      (-screenPosition.y * 0.5 + 0.5) * rect.height;

    roadJoinFloatingButton.style.left = `${x - 55}px`;
    roadJoinFloatingButton.style.top = `${y - 25}px`;
    roadJoinFloatingButton.style.display = "block";
  }

  function updateJoinButtonLabel() {
    if (joinRoadButton) {
      joinRoadButton.textContent =
        "🔗 Join Roads (" + roadsToJoin.length + "/2)";
    }
  }

  function saveMap() {
    const data = {
      objects: snapshotObjects(),
      roads: generatedRoads.map(road => ({
        points: road.userData.roadPoints,
        settings: road.userData.roadSettings
      })),
      joins: roadJoins.map(join => ({
  roadA: generatedRoads.indexOf(join.roadA),
  roadB: generatedRoads.indexOf(join.roadB)
})).filter(join => join.roadA >= 0 && join.roadB >= 0),

junctions: getTrafficJunctionData()
};

    try {
      localStorage.setItem(
        "baramati-editor-map",
        JSON.stringify(data)
      );
      say("Complete map saved, including roads!");
    } catch (error) {
      console.error(error);
      say("Map save failed. Browser storage may be full.");
    }
  }
    function finishRoad() {
    if (roadPoints.length < 2) {
      say("Road ke liye kam se kam 2 points chahiye.");
      return;
    }

    const widthInput = document.getElementById("roadWidth");
    const lanesInput = document.getElementById("roadLanes");
    const dividerInput = document.getElementById("roadDivider");
    const trafficInput = document.getElementById("roadTraffic");

    const width = Math.max(
      20, Math.min(300, Number(widthInput?.value) || 100)
    );

    const laneCount = Math.max(
      1, Math.min(8, Math.floor(Number(lanesInput?.value) || 2))
    );

    const hasDivider = dividerInput?.checked ?? true;
    const trafficDirection = trafficInput?.value || "both";

    if (hasDivider && laneCount < 2) {
      say("Centre divider ke liye kam se kam 2 lanes rakho.");
      return;
    }

    const savedPoints = roadPoints.map(point => point.toArray());
    const curve = createRoadCurve(roadPoints);

    const roadGroup = new THREE.Group();
    roadGroup.userData.kind = "road";

    const road = new THREE.Mesh(
      createRoadGeometry(curve, width),
      new THREE.MeshStandardMaterial({
        color: 0x292d32,
        roughness: 1,
        metalness: 0,
        side: THREE.DoubleSide
      })
    );

    road.userData.kind = "road";
    roadGroup.add(road);

    const edgeOffset = width / 2 - 1;

    roadGroup.add(
      createRoadStrip(curve, edgeOffset, 1, 0, 1, 0xe8e8e8, 8)
    );

    roadGroup.add(
      createRoadStrip(curve, -edgeOffset, 1, 0, 1, 0xe8e8e8, 8)
    );

    const dividerWidth = hasDivider ? Math.min(5, width * 0.06) : 0;
    const usableWidth = width - dividerWidth - 4;
    const laneWidth = usableWidth / laneCount;

    if (!hasDivider) {
      for (let i = 1; i < laneCount; i++) {
        const offset = -width / 2 + i * laneWidth;
        const dashCount = Math.max(12, roadPoints.length * 10);

        for (let d = 0; d < dashCount; d++) {
          const start = d / dashCount;
          const end = Math.min(start + 0.5 / dashCount, 1);

          roadGroup.add(
            createRoadStrip(
              curve, offset, 0.7, start, end, 0xf5f1d8, 8
            )
          );
        }
      }
    }

    if (hasDivider) {
      roadGroup.add(createCentreDivider(curve, width));
    }

    const directionCount = trafficDirection === "both" ? 2 : 1;
    const lanesPerDirection = Math.ceil(laneCount / directionCount);

    for (let i = 0; i < laneCount; i++) {
      const offset = -width / 2 + (i + 0.5) * laneWidth;

      const direction = trafficDirection === "both"
        ? (i < lanesPerDirection ? 1 : -1)
        : 1;

      roadGroup.add(
        createDirectionArrow(curve, 0.25, offset, direction)
      );

      roadGroup.add(
        createDirectionArrow(curve, 0.75, offset, direction)
      );
    }

    roadGroup.userData.roadPoints = savedPoints;
    roadGroup.userData.roadSettings = {
      width,
      laneCount,
      hasDivider,
      trafficDirection
    };

    scene.add(roadGroup);
    generatedRoads.push(roadGroup);

    addTrafficToRoad(
      THREE,
      scene,
      curve,
      width,
      laneCount,
      trafficDirection,
      roadGroup
    );

    roadMode = false;
    roadPoints = [];

    clearRoadMarkers();
    updateRoadInfo();

    say("Road created successfully.");
    saveMap();
  }

  function findObjectAt(event) {
    const rect = canvas.getBoundingClientRect();

    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(
      objects.flatMap(obj => obj.children),
      true
    );

    if (!hits.length) return null;

    let obj = hits[0].object;

    while (obj.parent && !objects.includes(obj)) {
      obj = obj.parent;
    }

    return obj;
  }

  function findRoadAt(event) {
    const rect = canvas.getBoundingClientRect();

    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(generatedRoads, true);

    if (!hits.length) return null;

    let road = hits[0].object;

    while (road.parent && !generatedRoads.includes(road)) {
      road = road.parent;
    }

    return generatedRoads.includes(road)
  ? { road, point: hits[0].point.clone() }
  : null;
  }

  // RIGHT CLICK + DRAG = FREE MAP PAN
  canvas.addEventListener("contextmenu", event => {
    event.preventDefault();
  });

  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 2) return;

    const playerButton = document.getElementById("playerMode");

    if (playerButton?.textContent.includes("ON")) return;

    event.preventDefault();

    if (roadMode) {
      say("Map pan active. Road points ke liye left-click use karo.");
    }

    const point = getPanPoint(event);
    if (!point) return;

    panning = true;
    panPointerId = event.pointerId;
    panLastX = event.clientX;
    panLastY = event.clientY;
    panStartPoint.copy(point);

    canvas.setPointerCapture(event.pointerId);
    say("Map pan: drag karke map move karo.");
  });

  canvas.addEventListener("pointermove", event => {
    if (panning) {
      const point = getPanPoint(event);

      if (point) {
        const dx = panStartPoint.x - point.x;
        const dz = panStartPoint.z - point.z;

        camera.position.x += dx;
        camera.position.z += dz;

        panStartPoint.copy(point);
      }

      panLastX = event.clientX;
      panLastY = event.clientY;
      return;
    }

    if (!dragging) return;

    if (
      Math.hypot(
        event.clientX - downX,
        event.clientY - downY
      ) > 3
    ) {
      dragMoved = true;
    }

    if (!dragMoved) return;

    const point = getGroundPoint(event);
    if (!point) return;

    dragging.position.x = point.x;
    dragging.position.z = point.z;
  });

  canvas.addEventListener("pointerup", event => {
    if (panning && event.pointerId === panPointerId) {
      stopPan(event);
    }
  });

  canvas.addEventListener("pointercancel", event => {
    if (panning && event.pointerId === panPointerId) {
      stopPan(event);
    }
  });

  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;

    const point = getGroundPoint(event);
    if (!point) return;

    if (roadMode) {
      addRoadPoint(point);
      return;
    }

    if (placing) {
      saveHistory();

      const obj = makeObject(objectType.value, point);
      selectedRoad = null;
      updateFloatingJoinButton(null);
      selectObject(obj);
      placing = false;

      say(obj.userData.kind + " placed. You can now move it.");
      return;
    }

    const hitObject = findObjectAt(event);

    if (hitObject) {
      selectedRoad = null;
      selectObject(hitObject);

      dragging = hitObject;
      dragStartSnapshot = snapshotObjects();
      dragMoved = false;

      downX = event.clientX;
      downY = event.clientY;

      canvas.setPointerCapture(event.pointerId);
      say("Selected. Drag to move, Q/E to rotate, +/- to resize.");

    } else {
      const roadHit = findRoadAt(event);

if (roadHit) {
  const road = roadHit.road;

  selectedRoad = road;
  updateFloatingJoinButton(road);
  selectObject(null);

  if (event.ctrlKey) {
    const existingIndex = roadsToJoin.findIndex(
      item => item.road === road
    );

    if (existingIndex !== -1) {
      roadsToJoin.splice(existingIndex, 1);
    } else {
      if (roadsToJoin.length >= 2) {
        roadsToJoin.shift();
      }

      roadsToJoin.push({
        road,
        point: roadHit.point
      });
    }

    updateJoinButtonLabel();

    say(
      "Join selection: " +
      roadsToJoin.length +
      "/2. Dono roads ke junction points select karo."
    );

  } else {
    roadsToJoin = [{
      road,
      point: roadHit.point
    }];

    updateJoinButtonLabel();

    say(
      "Road point selected. Doosri road ke junction point par Ctrl + Click karo."
    );
  }

  return;
}

   selectedRoad = null;
updateFloatingJoinButton(null);

if (selected) {
  saveHistory();
        selected.position.x = point.x;
        selected.position.z = point.z;
        say("Selected object moved.");
      } else {
        say("Choose an object or select a road.");
      }
    }
  });

  function finishDrag(event) {
    if (!dragging) return;

    if (dragMoved) {
      saveHistory(dragStartSnapshot);
      say("Object moved.");
    }

    dragging = null;
    dragStartSnapshot = null;
    dragMoved = false;

    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);

  function rotateSelected(direction) {
    if (!selected) {
      say("Select an object first.");
      return;
    }

    saveHistory();
    selected.rotation.y += direction * Math.PI / 12;
    say("Object rotated.");
  }

  function resizeSelected(multiplier) {
    if (!selected) {
      say("Select an object first.");
      return;
    }

    const nextScale = selected.scale.x * multiplier;

    if (nextScale < 0.25 || nextScale > 4) {
      say("Maximum or minimum size reached.");
      return;
    }

    saveHistory();
    selected.scale.multiplyScalar(multiplier);
    say("Object size changed.");
  }

  function deleteSelected() {
    if (selectedRoad) {
      removeTrafficFromRoad(selectedRoad);

      for (let i = roadJoins.length - 1; i >= 0; i--) {
        const join = roadJoins[i];

        if (
          join.roadA === selectedRoad ||
          join.roadB === selectedRoad
        ) {
          scene.remove(join.surface);
          join.surface.geometry.dispose();
          join.surface.material.dispose();
          roadJoins.splice(i, 1);
        }
      }

      roadsToJoin = roadsToJoin.filter(
        road => road !== selectedRoad
      );

      updateJoinButtonLabel();
      scene.remove(selectedRoad);

      const roadIndex = generatedRoads.indexOf(selectedRoad);

      if (roadIndex !== -1) {
        generatedRoads.splice(roadIndex, 1);
      }

      selectedRoad = null;
      selectObject(null);
      saveMap();
      say("Road and its traffic deleted.");
      return;
    }

    if (!selected) {
      say("Pehle object select karo.");
      return;
    }
        saveHistory();
    scene.remove(selected);

    const index = objects.indexOf(selected);
    if (index !== -1) objects.splice(index, 1);

    selectObject(null);
    say("Object deleted.");
  }

  const deleteButton = document.getElementById("deleteObject");

  if (deleteButton) {
    deleteButton.onclick = deleteSelected;
  }

  const joinRoadButton = document.createElement("button");
  const roadJoinFloatingButton = document.createElement("button");

roadJoinFloatingButton.id = "roadJoinFloatingButton";
roadJoinFloatingButton.textContent = "🔗 JOIN";
roadJoinFloatingButton.style.position = "fixed";
roadJoinFloatingButton.style.zIndex = "20";
roadJoinFloatingButton.style.width = "110px";
roadJoinFloatingButton.style.display = "none";
roadJoinFloatingButton.style.background = "#22b573";
roadJoinFloatingButton.style.color = "white";
roadJoinFloatingButton.style.fontWeight = "bold";

document.body.appendChild(roadJoinFloatingButton);

roadJoinFloatingButton.onclick = () => {
  joinSelectedRoads();
};
  joinRoadButton.id = "joinRoads";
  joinRoadButton.className = "primary";
  joinRoadButton.textContent = "🔗 Join Roads (0/2)";

  if (deleteButton) {
    deleteButton.insertAdjacentElement("afterend", joinRoadButton);
  }

  joinRoadButton.onclick = joinSelectedRoads;

  const deleteRoadButton = document.createElement("button");
  deleteRoadButton.id = "deleteRoad";
  deleteRoadButton.className = "danger";
  deleteRoadButton.textContent = "🛣️ Delete Selected Road";

  if (deleteButton) {
    deleteButton.insertAdjacentElement("afterend", deleteRoadButton);
  }

  deleteRoadButton.onclick = () => {
    if (!selectedRoad) {
      say("Pehle road par click karke select karo.");
      return;
    }

    deleteSelected();
  };

  function keyboardHandler(event) {
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) return;

    const key = event.key.toLowerCase();

    if (key === "q") {
      rotateSelected(-1);
    } else if (key === "e") {
      rotateSelected(1);
    } else if (key === "+" || key === "=") {
      resizeSelected(1.1);
    } else if (key === "-") {
      resizeSelected(0.9);
    } else if (key === "delete" || key === "backspace") {
      deleteSelected();
    }
  }

  window.addEventListener("keydown", keyboardHandler);

  canvas.addEventListener("wheel", event => {
    const playerButton = document.getElementById("playerMode");

    if (
      playerButton &&
      playerButton.textContent.includes("ON")
    ) return;

    if (!selected) return;

    event.preventDefault();
    resizeSelected(event.deltaY < 0 ? 1.05 : 0.95);
  }, { passive: false });

  function runCommand(raw) {
    const text = raw.toLowerCase().trim();

    if (!text) return;

    if (
      text.includes("delete") ||
      text.includes("remove") ||
      text.includes("hatao") ||
      text.includes("मिटाओ")
    ) {
      deleteSelected();
      return;
    }

    if (text.includes("save") || text.includes("सेव")) {
      saveMap();
      return;
    }

    if (text.includes("left") || text.includes("बाएं")) {
      rotateSelected(-1);
      return;
    }

    if (text.includes("right") || text.includes("दाएं")) {
      rotateSelected(1);
      return;
    }

    if (
      text.includes("big") ||
      text.includes("bada") ||
      text.includes("बड़ा")
    ) {
      resizeSelected(1.1);
      return;
    }

    if (
      text.includes("small") ||
      text.includes("chota") ||
      text.includes("छोटा")
    ) {
      resizeSelected(0.9);
      return;
    }

    const types = [
      ["hospital", ["hospital", "हॉस्पिटल"]],
      ["house", ["house", "ghar", "घर"]],
      ["shop", ["shop", "dukan", "दुकान"]],
      ["tree", ["tree", "ped", "पेड़"]],
      ["light", ["light", "street light", "लाइट"]],
      ["building", ["building", "इमारत"]]
    ];

    const match = types.find(([, words]) =>
      words.some(word => text.includes(word))
    );

    if (match) {
      objectType.value = match[0];
      placing = true;
      roadMode = false;
      say(match[0] + " selected. Now click on the map.");
      return;
    }

    say("Command supported nahi hai. Object ka naam likho.");
  }

  function restore(snapshot) {
    objects.forEach(obj => scene.remove(obj));
    objects.length = 0;

    selectObject(null);

    snapshot.forEach(item => {
      const obj = makeObject(
        item.type,
        new THREE.Vector3(...item.position)
      );

      obj.rotation.y = item.rotation || 0;

      if (item.scale) {
        obj.scale.fromArray(item.scale);
      }
    });
  }

  function loadSaved() {
    const raw = localStorage.getItem("baramati-editor-map");
    if (!raw) return;

    try {
      const data = JSON.parse(raw);

      const savedObjects = Array.isArray(data)
        ? data
        : data.objects || [];

      savedObjects.forEach(item => {
        const obj = makeObject(
          item.type,
          new THREE.Vector3(...item.position)
        );

        obj.rotation.y = item.rotation || 0;

        if (item.scale) {
          obj.scale.fromArray(item.scale);
        }
      });

      if (!Array.isArray(data) && Array.isArray(data.roads)) {
        data.roads.forEach(savedRoad => {
          if (
            !Array.isArray(savedRoad.points) ||
            savedRoad.points.length < 2
          ) return;

          const settings = savedRoad.settings || {};

          const widthInput = document.getElementById("roadWidth");
          const lanesInput = document.getElementById("roadLanes");
          const dividerInput = document.getElementById("roadDivider");
          const trafficInput = document.getElementById("roadTraffic");

          if (widthInput) widthInput.value = settings.width ?? 100;
          if (lanesInput) lanesInput.value = settings.laneCount ?? 2;
          if (dividerInput) {
            dividerInput.checked = settings.hasDivider ?? true;
          }

          if (trafficInput) {
            trafficInput.value = settings.trafficDirection || "both";
          }

          roadPoints = savedRoad.points.map(
            point => new THREE.Vector3(...point)
          );

                 finishRoad();
        });
      }

      if (Array.isArray(data.junctions)) {
  data.junctions.forEach(savedJunction => {
    const members = (savedJunction.members || [])
      .map(member => {
        const road = generatedRoads[member.roadIndex];

        if (!road || !Number.isFinite(Number(member.t))) {
          return null;
        }

        const points = road.userData.roadPoints.map(
          point => new THREE.Vector3(...point)
        );

        const curve = createRoadCurve(points);
        const t = Math.max(0, Math.min(1, Number(member.t)));

        return {
          road,
          t,
          point: curve.getPointAt(t)
        };
      })
      .filter(Boolean);

    if (members.length < 2) return;

    if (!restoreTrafficJunction(savedJunction)) return;

    const anchor = members[0];

    for (let i = 1; i < members.length; i++) {
      const other = members[i];

    makeJoinSurface(anchor.road, other.road, {
  pointA: anchor.point,
  pointB: other.point,
  tA: anchor.t,
  tB: other.t,
  junctionId: savedJunction.id
});
    }
  });

} else if (Array.isArray(data.joins)) {

  // Purane saved maps ke liye compatibility
  data.joins.forEach(savedJoin => {
    const roadA = generatedRoads[savedJoin.roadA];
    const roadB = generatedRoads[savedJoin.roadB];

    if (!roadA || !roadB) return;

    const result = joinTrafficRoads(roadA, roadB);

    if (result.success) {
      makeJoinSurface(roadA, roadB, result);
    }
  });
}

      roadPoints = [];
      roadMode = false;
      clearRoadMarkers();
      updateRoadInfo();

      say("Saved map and roads successfully restored!");

    } catch (error) {
      console.error(error);
      say("Saved map could not be loaded.");
    }
  }

  document.getElementById("send").onclick = () => {
    runCommand(command.value);
    command.value = "";
  };

  command.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      runCommand(command.value);
      command.value = "";
    }
  });

  document.getElementById("startRoad").onclick = () => {
    placing = false;
    roadMode = true;
    roadPoints = [];
    clearRoadMarkers();
    updateRoadInfo();
    say("Road mode ON. Left-click map to add road points.");
  };

  document.getElementById("undoRoadPoint").onclick = undoRoadPoint;
  document.getElementById("finishRoad").onclick = finishRoad;
  document.getElementById("cancelRoad").onclick = cancelRoad;

  document.getElementById("placeMode").onclick = () => {
    roadMode = false;
    placing = true;
    say("Placement enabled. Left-click the map.");
  };

  document.getElementById("selectMode").onclick = () => {
    roadMode = false;
    placing = false;
    say("Select mode enabled.");
  };

  document.getElementById("save").onclick = saveMap;

  document.getElementById("undo").onclick = () => {
    if (!undoStack.length) {
      say("Nothing to undo.");
      return;
    }

    redoStack.push(snapshotObjects());
    restore(undoStack.pop());
    say("Undo complete.");
  };

  document.getElementById("redo").onclick = () => {
    if (!redoStack.length) {
      say("Nothing to redo.");
      return;
    }

    undoStack.push(snapshotObjects());
    restore(redoStack.pop());
    say("Redo complete.");
  };

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  const voiceButton = document.getElementById("voice");

  if (SpeechRecognition && voiceButton) {
    const recognition = new SpeechRecognition();

    recognition.lang = "hi-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    voiceButton.onclick = () => {
      recognition.start();
      say("Listening...");
    };

    recognition.onresult = event => {
      const spoken = event.results[0][0].transcript;
      command.value = spoken;
      runCommand(spoken);
    };

    recognition.onerror = () => {
      say("Voice recognition error. Try again.");
    };

  } else if (voiceButton) {
    voiceButton.disabled = true;
    voiceButton.textContent = "Voice not supported in this browser";
  }

  loadSaved();

  say("Baramati Editor ready. Right-click + drag to pan map.");

  return {
    runCommand,
    saveMap,
    rotateSelected,
    resizeSelected,
    deleteSelected,
    startRoad: () => {
      placing = false;
      roadMode = true;
      roadPoints = [];
      clearRoadMarkers();
      updateRoadInfo();
    },
    finishRoad,
    cancelRoad,
    undoRoadPoint
  };
}

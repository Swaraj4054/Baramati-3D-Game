import * as THREE from "three";

export function setupPlayer(scene, camera) {
  const status = document.getElementById("status");
  const button = document.getElementById("playerMode");

  if (!button) {
    if (status) status.textContent = "Player button not found.";
    return;
  }

  const player = new THREE.Group();
  player.userData.kind = "pedestrian";
  const material = color =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

  const skin = material(0xe8b58d);
  const shirt = material(0x1769aa);
  const pants = material(0x26344d);
  const shoes = material(0x20242b);
  const hair = material(0x24180f);
  const white = material(0xffffff);
  const dark = material(0x171717);

  function addMesh(parent, geometry, mat, position) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // BODY
  addMesh(player, new THREE.BoxGeometry(36, 48, 22), shirt, [0, 66, 0]);
  addMesh(player, new THREE.CylinderGeometry(7, 7, 10, 12), skin, [0, 94, 0]);

  // HEAD
  addMesh(player, new THREE.SphereGeometry(18, 20, 16), skin, [0, 111, 0]);

  addMesh(
    player,
    new THREE.SphereGeometry(18.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    hair,
    [0, 116, 0]
  );

  // EYES
  addMesh(player, new THREE.SphereGeometry(3, 10, 8), white, [-7, 112, 15]);
  addMesh(player, new THREE.SphereGeometry(3, 10, 8), white, [7, 112, 15]);
  addMesh(player, new THREE.SphereGeometry(1.5, 8, 6), dark, [-7, 112, 17.3]);
  addMesh(player, new THREE.SphereGeometry(1.5, 8, 6), dark, [7, 112, 17.3]);

  // ARMS
  const armGeometry = new THREE.BoxGeometry(12, 42, 13);

  const leftArm = new THREE.Group();
  leftArm.position.set(-25, 86, 0);
  addMesh(leftArm, armGeometry, skin, [0, -20, 0]);
  player.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(25, 86, 0);
  addMesh(rightArm, armGeometry, skin, [0, -20, 0]);
  player.add(rightArm);

  // LEGS
  const legGeometry = new THREE.BoxGeometry(15, 40, 16);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-10, 43, 0);
  addMesh(leftLeg, legGeometry, pants, [0, -20, 0]);
  addMesh(leftLeg, new THREE.BoxGeometry(17, 9, 25), shoes, [0, -40, 5]);
  player.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(10, 43, 0);
  addMesh(rightLeg, legGeometry, pants, [0, -20, 0]);
  addMesh(rightLeg, new THREE.BoxGeometry(17, 9, 25), shoes, [0, -40, 5]);
  player.add(rightLeg);

  // PLAYER START POSITION
  player.position.set(0, 3, 0);
  player.scale.setScalar(0.2);
  scene.add(player);

  // CAMERA SETTINGS
  const oldCameraPosition = camera.position.clone();
  const oldCameraTarget = new THREE.Vector3(0, 0, 0);
  const oldCameraUp = camera.up.clone();

  let cameraDistance = 470;
  let cameraYawOffset = 0;
  let cameraMode = 1;

  const desiredCameraPosition = new THREE.Vector3();
  const cameraTarget = new THREE.Vector3();

  let playerMode = false;
  let rotatingCamera = false;
  let lastPointerX = 0;

  // JUMP SETTINGS
  let isJumping = false;
  let jumpVelocity = 0;

  const JUMP_POWER = 360;
  const GRAVITY = 900;

  const cameraCanvas = document.querySelector("#game canvas");

  // CAMERA MOUSE CONTROLS
  if (cameraCanvas) {
    cameraCanvas.addEventListener("contextmenu", event => {
      event.preventDefault();
    });

    cameraCanvas.addEventListener("pointerdown", event => {
      if (!playerMode || event.button !== 2) return;

      rotatingCamera = true;
      lastPointerX = event.clientX;
      cameraCanvas.setPointerCapture(event.pointerId);
    });

    cameraCanvas.addEventListener("pointermove", event => {
      if (!rotatingCamera) return;

      const movementX = event.clientX - lastPointerX;
      lastPointerX = event.clientX;

      cameraYawOffset -= movementX * 0.006;
    });

    cameraCanvas.addEventListener("pointerup", () => {
      rotatingCamera = false;
    });

    cameraCanvas.addEventListener("pointercancel", () => {
      rotatingCamera = false;
    });

    // ZOOM
    cameraCanvas.addEventListener("wheel", event => {
      if (!playerMode) return;

      event.preventDefault();

      cameraDistance += event.deltaY * 0.5;
      cameraDistance = THREE.MathUtils.clamp(
        cameraDistance,
        180,
        1800
      );
    }, { passive: false });
  }

  const keys = Object.create(null);
  const clock = new THREE.Clock();

  let walkTime = 0;

  // MAP BOUNDARIES
  const MAP_HALF_WIDTH = 9000;
  const MAP_HALF_DEPTH = 5062.5;
  const PLAYER_RADIUS = 6;

  const obstacleBox = new THREE.Box3();

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  // ROAD, AIRPORT FLOOR AND GROUND HEIGHT DETECTION
  const groundRaycaster = new THREE.Raycaster();
  const groundRayOrigin = new THREE.Vector3();
  const groundRayDirection = new THREE.Vector3(0, -1, 0);

  function getPlayerGroundY() {
    const airport = window.airport;
    if (airport && typeof airport.getGroundHeightAt === "function") {
      const airportFloorY = airport.getGroundHeightAt(player.position);
      if (airportFloorY !== null && airportFloorY !== undefined) {
        return airportFloorY + 0.4;
      }
    }

    groundRayOrigin.set(
      player.position.x,
      1000,
      player.position.z
    );

    groundRaycaster.set(
      groundRayOrigin,
      groundRayDirection
    );

    const roads = scene.children.filter(
      object => object.userData &&
        object.userData.kind === "road"
    );

    const hits = groundRaycaster.intersectObjects(roads, true);

    const surfaceY = hits.length ? hits[0].point.y : 1;

    return surfaceY + 0.4;
  }

  // CAMERA VIEW SELECTOR
  function setCameraMode(mode) {
    cameraMode = mode;

    const names = {
      1: "Third-Person View",
      2: "Top View",
      3: "First-Person View",
      4: "High View"
    };

    setStatus(
      `${names[mode]} | W/S Move | A/D Turn | Space Jump | Mouse Wheel Zoom`
    );
  }

  // COLLISION
  function canMoveTo(nextX, nextZ) {
    if (
      nextX < -MAP_HALF_WIDTH + PLAYER_RADIUS ||
      nextX > MAP_HALF_WIDTH - PLAYER_RADIUS ||
      nextZ < -MAP_HALF_DEPTH + PLAYER_RADIUS ||
      nextZ > MAP_HALF_DEPTH - PLAYER_RADIUS
    ) {
      return false;
    }

    const airportRoot = window.airport?.root;

    for (const object of scene.children) {
      if (
        object === player ||
        (airportRoot && object === airportRoot) ||
        !object.userData ||
        !object.userData.kind ||
        object.userData.kind === "pedestrian" ||
        object.userData.kind === "vehicle" ||
        object.userData.kind === "road" ||
        object.userData.kind === "roadMarking"
      ) {
        continue;
      }

      obstacleBox.setFromObject(object);
      const minX = obstacleBox.min.x - PLAYER_RADIUS;
      const maxX = obstacleBox.max.x + PLAYER_RADIUS;
      const minZ = obstacleBox.min.z - PLAYER_RADIUS;
      const maxZ = obstacleBox.max.z + PLAYER_RADIUS;

      if (
        nextX > minX &&
        nextX < maxX &&
        nextZ > minZ &&
        nextZ < maxZ
      ) {
        return false;
      }
    }

    return true;
  }

  // PLAYER MODE BUTTON
  button.addEventListener("click", () => {
    playerMode = !playerMode;

    button.textContent = playerMode
      ? "🎮 Player Mode: ON"
      : "🎮 Player Mode: OFF";

    if (playerMode) {
      document.getElementById("selectMode")?.click();
      setCameraMode(1);
    } else {
      camera.position.copy(oldCameraPosition);
      camera.up.copy(oldCameraUp);
      camera.lookAt(oldCameraTarget);

      rotatingCamera = false;
      cameraYawOffset = 0;

      isJumping = false;
      jumpVelocity = 0;

      setStatus("Player OFF: Map Editor ready.");

      Object.keys(keys).forEach(key => delete keys[key]);

      leftArm.rotation.x = 0;
      rightArm.rotation.x = 0;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
    }
  });

  // KEYBOARD
  window.addEventListener("keydown", event => {
    if (!playerMode) return;

    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) return;

    const key = event.key.toLowerCase();

    // CAMERA VIEWS
    if (["1", "2", "3", "4"].includes(key)) {
      event.preventDefault();
      setCameraMode(Number(key));
      return;
    }

    // JUMP
    if (key === " " || key === "spacebar") {
      event.preventDefault();

      if (!isJumping) {
        isJumping = true;
        jumpVelocity = JUMP_POWER;
      }

      return;
    }

    if (
      [
        "w", "a", "s", "d",
        "arrowup", "arrowdown",
        "arrowleft", "arrowright",
        "shift"
      ].includes(key)
    ) {
      event.preventDefault();
      keys[key] = true;
    }
  });

  window.addEventListener("keyup", event => {
    keys[event.key.toLowerCase()] = false;
  });

  window.addEventListener("blur", () => {
    Object.keys(keys).forEach(key => delete keys[key]);
    rotatingCamera = false;
  });

  // JUMP PHYSICS
  function updateJump(delta, groundY) {
    if (isJumping) {
      jumpVelocity -= GRAVITY * delta;
      player.position.y += jumpVelocity * delta;

      if (player.position.y <= groundY) {
        player.position.y = groundY;
        jumpVelocity = 0;
        isJumping = false;
      }
    } else {
      player.position.y = THREE.MathUtils.damp(
        player.position.y,
        groundY,
        12,
        delta
      );
    }
  }

  // PLAYER MOVEMENT AND TURNING
  function animatePlayer(delta) {
    const forward = keys.w || keys.arrowup;
    const backward = keys.s || keys.arrowdown;

    const left = keys.a || keys.arrowleft;
    const right = keys.d || keys.arrowright;

    const turnSpeed = 2.5;

    // TURN LEFT AND RIGHT
    if (left) {
      player.rotation.y += turnSpeed * delta;
    }

    if (right) {
      player.rotation.y -= turnSpeed * delta;
    }

    // FORWARD AND BACKWARD
    const moving = forward || backward;

    if (moving) {
      const direction = forward ? 1 : -1;
      const speed = keys.shift ? 620 : 330;
      const distance = speed * delta * direction;

      const nextX =
        player.position.x + Math.sin(player.rotation.y) * distance;

      const nextZ =
        player.position.z + Math.cos(player.rotation.y) * distance;

      if (canMoveTo(nextX, player.position.z)) {
        player.position.x = nextX;
      }

      if (canMoveTo(player.position.x, nextZ)) {
        player.position.z = nextZ;
      }

      walkTime += delta * (keys.shift ? 12 : 8);

      if (!isJumping) {
        const swing = Math.sin(walkTime) * 0.65;

        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.75;
        rightArm.rotation.x = swing * 0.75;
      }

    } else if (!isJumping) {
      leftLeg.rotation.x = THREE.MathUtils.damp(
        leftLeg.rotation.x, 0, 10, delta
      );

      rightLeg.rotation.x = THREE.MathUtils.damp(
        rightLeg.rotation.x, 0, 10, delta
      );

      leftArm.rotation.x = THREE.MathUtils.damp(
        leftArm.rotation.x, 0, 10, delta
      );

      rightArm.rotation.x = THREE.MathUtils.damp(
        rightArm.rotation.x, 0, 10, delta
      );
    }

    // JUMP POSE
    if (isJumping) {
      leftLeg.rotation.x = -0.35;
      rightLeg.rotation.x = -0.35;
      leftArm.rotation.x = -0.8;
      rightArm.rotation.x = -0.8;
    }

    // GROUND AND JUMP UPDATE
    const groundY = getPlayerGroundY();
    updateJump(delta, groundY);
  }

  // CAMERA FOLLOW AND FOUR VIEWS
  function updateCamera(delta) {
    const yaw = player.rotation.y + cameraYawOffset;

    const forwardX = Math.sin(player.rotation.y);
    const forwardZ = Math.cos(player.rotation.y);

    camera.up.set(0, 1, 0);

    if (cameraMode === 1) {
      // THIRD-PERSON
      const distance = cameraDistance;

      desiredCameraPosition.set(
        player.position.x - Math.sin(yaw) * distance,
        player.position.y + 47,
        player.position.z - Math.cos(yaw) * distance
      );

      cameraTarget.set(
        player.position.x,
        player.position.y + 13,
        player.position.z
      );

    } else if (cameraMode === 2) {
      // TOP VIEW
      desiredCameraPosition.set(
        player.position.x,
        player.position.y + Math.max(900, cameraDistance * 2.5),
        player.position.z
      );

      cameraTarget.set(
        player.position.x,
        player.position.y,
        player.position.z
      );

      camera.up.set(0, 0, -1);

    } else if (cameraMode === 3) {
      // FIRST-PERSON
      desiredCameraPosition.set(
        player.position.x,
        player.position.y + 21,
        player.position.z
      );

      cameraTarget.set(
        player.position.x + forwardX * 500,
        player.position.y + 21,
        player.position.z + forwardZ * 500
      );

    } else if (cameraMode === 4) {
      // HIGH VIEW
      const distance = cameraDistance * 1.8;

      desiredCameraPosition.set(
        player.position.x - Math.sin(yaw) * distance,
        player.position.y + 850,
        player.position.z - Math.cos(yaw) * distance
      );

      cameraTarget.set(
        player.position.x,
        player.position.y + 6,
        player.position.z
      );
    }

    camera.position.lerp(
      desiredCameraPosition,
      1 - Math.exp(-5 * delta)
    );

    camera.lookAt(cameraTarget);
  }

  // GAME LOOP
  function moveLoop() {
    requestAnimationFrame(moveLoop);

    const delta = Math.min(clock.getDelta(), 0.05);

    if (!playerMode) return;

    animatePlayer(delta);
    updateCamera(delta);
  }

  setStatus("Player ready. Space = Jump.");
  moveLoop();
}

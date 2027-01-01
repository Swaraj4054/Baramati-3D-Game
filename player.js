
import * as THREE from "three";

export function setupPlayer(scene, camera) {
  const status = document.getElementById("status");
  const button = document.getElementById("playerMode");

  if (!button) {
    if (status) status.textContent = "Player button not found.";
    return;
  }

  const player = new THREE.Group();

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

  player.position.set(0, -4, 0);
  scene.add(player);

  // CAMERA SETTINGS
  const oldCameraPosition = camera.position.clone();
  const oldCameraTarget = new THREE.Vector3(0, 0, 0);

  let cameraYaw = 0;
  let cameraDistance = 470;
  let cameraHeight = 235;

  const desiredCameraPosition = new THREE.Vector3();

  // CAMERA MOUSE CONTROLS
  const cameraCanvas = document.querySelector("#game canvas");

  let rotatingCamera = false;
  let lastPointerX = 0;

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

      cameraYaw -= movementX * 0.006;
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
        1100
      );
    }, { passive: false });
  }

  const keys = Object.create(null);
  const clock = new THREE.Clock();

  let playerMode = false;
  let walkTime = 0;

  // MAP BOUNDARIES
  const MAP_HALF_WIDTH = 6000;
  const MAP_HALF_DEPTH = 3375;
  const PLAYER_RADIUS = 30;

  const obstacleBox = new THREE.Box3();

  function setStatus(message) {
    if (status) status.textContent = message;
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

    for (const object of scene.children) {
      if (!object.userData || !object.userData.kind) continue;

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

      setStatus(
        "W/S Move | A/D Turn | Shift Run | Right Mouse Rotate | Wheel Zoom"
      );
    } else {
      camera.position.copy(oldCameraPosition);
      camera.lookAt(oldCameraTarget);

      rotatingCamera = false;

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

  // PLAYER MOVEMENT AND TURNING
  function animatePlayer(delta) {
    const forward = keys.w || keys.arrowup;
    const backward = keys.s || keys.arrowdown;

    const left = keys.a || keys.arrowleft;
    const right = keys.d || keys.arrowright;

    // LEFT-RIGHT TURNING
    const turnSpeed = 2.5;

    if (left) {
      player.rotation.y += turnSpeed * delta;
    }

    if (right) {
      player.rotation.y -= turnSpeed * delta;
    }

    // FORWARD-BACKWARD MOVEMENT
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

      const swing = Math.sin(walkTime) * 0.65;

      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;

      player.position.y =
        -4 + Math.abs(Math.sin(walkTime * 2)) * 3;

    } else {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, delta);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, delta);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0, 10, delta);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0, 10, delta);

      player.position.y = THREE.MathUtils.damp(
        player.position.y,
        -4,
        10,
        delta
      );
    }
  }

  // CAMERA FOLLOW + ROTATION
  function updateCamera(delta) {
    const offsetX = Math.sin(cameraYaw) * cameraDistance;
    const offsetZ = Math.cos(cameraYaw) * cameraDistance;

    desiredCameraPosition.set(
      player.position.x + offsetX,
      player.position.y + cameraHeight,
      player.position.z + offsetZ
    );

    camera.position.lerp(
      desiredCameraPosition,
      1 - Math.exp(-5 * delta)
    );

    camera.lookAt(
      player.position.x,
      player.position.y + 65,
      player.position.z
    );
  }

  // GAME LOOP
  function moveLoop() {
    requestAnimationFrame(moveLoop);

    const delta = Math.min(clock.getDelta(), 0.05);

    if (!playerMode) return;

    animatePlayer(delta);
    updateCamera(delta);
  }

  setStatus("Player ready. Collision system ON.");
  moveLoop();
}

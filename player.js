
import * as THREE from "three";

export function setupPlayer(scene, camera) {
  const status = document.getElementById("status");
  const button = document.getElementById("playerMode");

  if (!button) {
    if (status) status.textContent = "Player button not found.";
    return;
  }

  const player = new THREE.Group();
  player.name = "BaramatiPlayer";

  const mat = color => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85
  });

  const skin = mat(0xe8b58d);
  const shirt = mat(0x1769aa);
  const pants = mat(0x26344d);
  const shoes = mat(0x20242b);
  const hair = mat(0x24180f);
  const white = mat(0xffffff);
  const dark = mat(0x171717);

  function addMesh(parent, geometry, material, position) {
    const mesh = new THREE.Mesh(geometry, material);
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

  // CAMERA
  const oldCameraPosition = camera.position.clone();
  const oldCameraTarget = new THREE.Vector3(0, 0, 0);

  const cameraOffset = new THREE.Vector3(0, 235, 410);
  const desiredCameraPosition = new THREE.Vector3();

  const keys = Object.create(null);
  const clock = new THREE.Clock();

  let playerMode = false;
  let walkTime = 0;

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  button.addEventListener("click", () => {
    playerMode = !playerMode;

    button.textContent = playerMode
      ? "🎮 Player Mode: ON"
      : "🎮 Player Mode: OFF";

    if (playerMode) {
      document.getElementById("selectMode")?.click();
      setStatus("WASD / Arrow Keys = Move | Shift = Run");
    } else {
      camera.position.copy(oldCameraPosition);
      camera.lookAt(oldCameraTarget);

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
      ["w", "a", "s", "d", "arrowup", "arrowdown",
       "arrowleft", "arrowright", "shift"].includes(key)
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
  });

  // WALKING ANIMATION AND MOVEMENT
  function animatePlayer(delta) {
    const forward = keys.w || keys.arrowup;
    const backward = keys.s || keys.arrowdown;
    const left = keys.a || keys.arrowleft;
    const right = keys.d || keys.arrowright;

    const moving = forward || backward || left || right;

    if (moving) {
      walkTime += delta * (keys.shift ? 12 : 8);

      const swing = Math.sin(walkTime) * 0.65;

      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;

      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;

      player.position.y =
        -4 + Math.abs(Math.sin(walkTime * 2)) * 3;

      const direction = new THREE.Vector3(
        (right ? 1 : 0) - (left ? 1 : 0),
        0,
        (backward ? 1 : 0) - (forward ? 1 : 0)
      ).normalize();

      const speed = keys.shift ? 620 : 330;

      player.position.addScaledVector(
        direction,
        speed * delta
      );

      player.rotation.y = Math.atan2(
        direction.x,
        direction.z
      );

    } else {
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

      player.position.y = THREE.MathUtils.damp(
        player.position.y, -4, 10, delta
      );
    }
  }

  // SMOOTH CAMERA
  function updateCamera(delta) {
    desiredCameraPosition.set(
      player.position.x + cameraOffset.x,
      player.position.y + cameraOffset.y,
      player.position.z + cameraOffset.z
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

  setStatus("Improved Player ready!");
  moveLoop();
}

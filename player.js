
import * as THREE from "three";

export function setupPlayer(scene, camera) {
  const status = document.getElementById("status");
  const button = document.getElementById("playerMode");

  if (!button) {
    status.textContent = "Player button not found.";
    return;
  }

  // BOY PLAYER
  const player = new THREE.Group();

  const skin = new THREE.MeshStandardMaterial({ color: 0xf1bd91 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1769aa });
  const pants = new THREE.MeshStandardMaterial({ color: 0x26344d });
  const shoes = new THREE.MeshStandardMaterial({ color: 0x222222 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x24180f });

  // Body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(34, 48, 20),
    shirt
  );
  body.position.y = 65;
  player.add(body);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(17, 16, 12),
    skin
  );
  head.position.y = 101;
  player.add(head);

  // Hair
  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(17.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    , hair
  );
  hairMesh.position.y = 106;
  player.add(hairMesh);

  // Arms
  const armGeometry = new THREE.BoxGeometry(12, 43, 13);

  const leftArm = new THREE.Mesh(armGeometry, skin);
  leftArm.position.set(-24, 65, 0);
  player.add(leftArm);

  const rightArm = new THREE.Mesh(armGeometry, skin);
  rightArm.position.set(24, 65, 0);
  player.add(rightArm);

  // Legs
  const legGeometry = new THREE.BoxGeometry(14, 42, 16);

  const leftLeg = new THREE.Mesh(legGeometry, pants);
  leftLeg.position.set(-10, 20, 0);
  player.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeometry, pants);
  rightLeg.position.set(10, 20, 0);
  player.add(rightLeg);

  // Shoes
  const shoeGeometry = new THREE.BoxGeometry(16, 9, 25);

  const leftShoe = new THREE.Mesh(shoeGeometry, shoes);
  leftShoe.position.set(-10, 3, -3);
  player.add(leftShoe);

  const rightShoe = new THREE.Mesh(shoeGeometry, shoes);
  rightShoe.position.set(10, 3, -3);
  player.add(rightShoe);

  player.position.set(0, -4, 0);
  scene.add(player);

  // CAMERA SETTINGS
  const oldCameraPosition = camera.position.clone();
  const oldCameraTarget = new THREE.Vector3(0, 0, 0);

  let playerMode = false;
  const keys = {};

  function updateCamera() {
    camera.position.set(
      player.position.x,
      player.position.y + 210,
      player.position.z + 360
    );

    camera.lookAt(
      player.position.x,
      player.position.y + 60,
      player.position.z
    );
  }

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  // PLAYER MODE BUTTON
  button.addEventListener("click", () => {
    playerMode = !playerMode;

    if (playerMode) {
      const selectButton = document.getElementById("selectMode");
      if (selectButton) selectButton.click();

      button.textContent = "🎮 Player Mode: ON";
      updateCamera();
      setStatus("Player ON: W A S D se chalo. Shift = fast.");
    } else {
      button.textContent = "🎮 Player Mode: OFF";
      camera.position.copy(oldCameraPosition);
      camera.lookAt(oldCameraTarget);
      setStatus("Player OFF: Map Editor ready.");
      for (const key in keys) keys[key] = false;
    }
  });

  // KEYBOARD MOVEMENT
  window.addEventListener("keydown", (event) => {
    if (!playerMode) return;

    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) return;

    const key = event.key.toLowerCase();

    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      event.preventDefault();
      keys[key] = true;
    }
  });

  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    keys[key] = false;
  });

  window.addEventListener("blur", () => {
    for (const key in keys) keys[key] = false;
  });

  // MOVEMENT LOOP
  function moveLoop() {
    requestAnimationFrame(moveLoop);

    if (!playerMode) return;

    const speed = keys.shift ? 110 : 45;
    let moved = false;

    if (keys.w || keys.arrowup) {
      player.position.z -= speed;
      moved = true;
    }

    if (keys.s || keys.arrowdown) {
      player.position.z += speed;
      moved = true;
    }

    if (keys.a || keys.arrowleft) {
      player.position.x -= speed;
      moved = true;
    }

    if (keys.d || keys.arrowright) {
      player.position.x += speed;
      moved = true;
    }

    if (moved) updateCamera();
  }

  moveLoop();

  setStatus("Player ready. Click Player Mode to start.");
}

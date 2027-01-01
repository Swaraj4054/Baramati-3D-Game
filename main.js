
import * as THREE from "three";
import { createRoadMap } from "./buildings.js";
import { setupEditor } from "./editor.js";
import { setupPlayer } from "./player.js";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc8e2);

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  1,
  20000
);

camera.position.set(0, 8500, 6500);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;

document.getElementById("game").appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x65734e, 2));

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(-500, 1000, 500);
scene.add(sun);

const status = document.getElementById("status");

const roadMap = createRoadMap(THREE, scene, message => {
  status.textContent = message;
});

async function start() {
  try {
    await roadMap.load();

    setupEditor(THREE, scene, camera, renderer);
    setupPlayer(scene, camera);

    status.textContent = "Baramati 3D Editor and Player ready!";
  } catch (error) {
    console.error(error);
    status.textContent = "Loading failed: " + error.message;
  }
}

function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}

animate();
start();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

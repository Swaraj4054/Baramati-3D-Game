import * as THREE from "three";
import { createRoadMap } from "./buildings.js";
import { setupEditor } from "./editor.js";
import { setupPlayer } from "./player.js";
import { createBaramatiBusStand } from "./baramatiBusStand.js";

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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

document.getElementById("game").appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x65734e, 1.8));

const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(-500, 1200, 500);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 100;
sun.shadow.camera.far = 6000;
const d = 2200;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
scene.add(sun);

const status = document.getElementById("status");

const roadMap = createRoadMap(THREE, scene, message => {
  status.textContent = message;
});

let busStand = null;

async function start() {
  try {
    const mapData = await roadMap.load();

    const anchor = mapData?.busStandAnchor ?? { x: 0, y: 0, z: 0 };
    busStand = createBaramatiBusStand(
      scene,
      {
        x: anchor.x,
        y: anchor.y,
        z: anchor.z,
        scale: 2.2
      },
      renderer
    );
    window.busStand = busStand;

    setupEditor(THREE, scene, camera, renderer);
    setupPlayer(scene, camera);

    status.textContent = "Baramati 3D Editor, Player, and Bus Stand ready!";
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

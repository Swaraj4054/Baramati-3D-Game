import * as THREE from "three";
import { createRoadMap } from "./buildings.js";
import { setupEditor } from "./editor.js";
import { setupPlayer } from "./player.js";
import { AirportController } from "./airportSystem.js";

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

const airport = new AirportController(scene, {
  origin: { lat: 18.151, lng: 74.577 }, // Baramati reference
  scale: 12, // Map scale (18000 units) ke hisaab se starting size
});
airport.setWorldPosition(7200, 3, -4680);
airport.setRotationY(-0.55);
airport.spawnPassengers(20);

// Browser console (F12) se live move/scale/rotate karne ke liye
window.airport = airport;

const clock = new THREE.Clock();
let airportModelLoaded = false;

// Optional: apni real airport GLB file ka path yahan rakhein
const AIRPORT_GLB_URL = "./assets/models/airport.glb";

async function start() {
  try {
    const mapData = await roadMap.load();

    // Agar buildings.js ne airportAnchor diya hai to exact top-right map zone par shift karein
    if (mapData?.airportAnchor) {
      airport.setWorldPosition(
        mapData.airportAnchor.x,
        mapData.airportAnchor.y,
        mapData.airportAnchor.z
      );
    }

    // Agar GLB file abhi repo mein nahi hai to game crash na ho
    try {
      await airport.loadRealAirportGLB(AIRPORT_GLB_URL);
      airportModelLoaded = true;
    } catch (glbErr) {
      console.warn("Airport GLB not loaded yet:", glbErr.message);
    }

    setupEditor(THREE, scene, camera, renderer);
    setupPlayer(scene, camera);

    status.textContent = airportModelLoaded
      ? "Baramati 3D Editor, Player, and Airport ready!"
      : "Baramati 3D Editor and Player ready! (Add airport.glb to show real model)";
  } catch (error) {
    console.error(error);
    status.textContent = "Loading failed: " + error.message;
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  airport.update(dt);
  renderer.render(scene, camera);
}

animate();
start();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

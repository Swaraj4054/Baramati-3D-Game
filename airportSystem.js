import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export class AirportController {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.origin = options.origin || { lat: 18.151, lng: 74.577 };

    this.root = new THREE.Group();
    this.root.name = "BaramatiAirportRoot";
    this.root.userData.kind = "airport";

    this.proceduralGroup = new THREE.Group();
    this.proceduralGroup.name = "ProceduralAirport";
    this.root.add(this.proceduralGroup);

    this.glbGroup = new THREE.Group();
    this.glbGroup.name = "RealAirportGLB";
    this.root.add(this.glbGroup);

    this.walkableMeshes = [];
    this.people = [];
    this.beaconLight = null;
    this.loader = new GLTFLoader();

    this._buildProceduralAirport();

    this.root.scale.setScalar(options.scale ?? 1);
    this.scene.add(this.root);
  }

  _registerWalkable(mesh) {
    mesh.receiveShadow = true;
    mesh.userData.airportWalkable = true;
    this.walkableMeshes.push(mesh);
  }

  _buildProceduralAirport() {
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(520, 4, 320),
      new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.9 })
    );
    apron.position.set(0, 2, 0);
    this._registerWalkable(apron);
    this.proceduralGroup.add(apron);

    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(1100, 5, 72),
      new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.88 })
    );
    runway.position.set(220, 2.6, -155);
    this._registerWalkable(runway);

    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let i = -4; i <= 4; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(56, 0.4, 7), stripeMat);
      stripe.position.set(220 + i * 105, 5.2, -155);
      this.proceduralGroup.add(stripe);
    }

    const terminalFloor = new THREE.Mesh(
      new THREE.BoxGeometry(280, 4, 110),
      new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.6 })
    );
    terminalFloor.position.set(-85, 4, 35);
    this._registerWalkable(terminalFloor);
    this.proceduralGroup.add(terminalFloor);

    const terminalRoof = new THREE.Mesh(
      new THREE.BoxGeometry(286, 10, 104),
      new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.5 })
    );
    terminalRoof.position.set(-85, 58, 35);
    this.proceduralGroup.add(terminalRoof);

    const glassWall = new THREE.Mesh(
      new THREE.BoxGeometry(274, 46, 96),
      new THREE.MeshStandardMaterial({
        color: 0x58a6d8,
        transparent: true,
        opacity: 0.55,
        roughness: 0.15
      })
    );
    glassWall.position.set(-85, 30, 35);
    this.proceduralGroup.add(glassWall);

    const towerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 24, 150, 12),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 })
    );
    towerShaft.position.set(125, 77, 55);
    this.proceduralGroup.add(towerShaft);

    const towerCab = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 24, 28, 12),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82,
        roughness: 0.15
      })
    );
    towerCab.position.set(125, 162, 55);
    this.proceduralGroup.add(towerCab);

    this.beaconLight = new THREE.PointLight(0x38bdf8, 80, 900);
    this.beaconLight.position.set(125, 182, 55);
    this.proceduralGroup.add(this.beaconLight);
  }

  async loadRealAirportGLB(url) {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        gltf => {
          this.glbGroup.clear();
          this.glbGroup.add(gltf.scene);

          // Procedural base hide karein jab real GLB load ho jaye
          this.proceduralGroup.visible = false;

          this.walkableMeshes = [];
          gltf.scene.traverse(child => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              this.walkableMeshes.push(child);
            }
          });

          resolve(gltf.scene);
        },
        undefined,
        err => reject(err)
      );
    });
  }

  setWorldPosition(x, y, z) {
    this.root.position.set(x, y, z);
  }

  setRotationY(radians) {
    this.root.rotation.y = radians;
  }

  setScale(scale) {
    this.root.scale.setScalar(scale);
  }

  spawnPassengers(count = 20) {
    // Purane NPCs saaf karein
    for (const p of this.people) {
      this.root.remove(p.mesh);
    }
    this.people = [];

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d });

    for (let i = 0; i < count; i++) {
      const person = new THREE.Group();
      person.userData.kind = "passenger";

      const torso = new THREE.Mesh(new THREE.BoxGeometry(4, 11, 3), bodyMat);
      torso.position.y = 8;
      person.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 8), headMat);
      head.position.y = 15.5;
      person.add(head);

      const x = -200 + Math.random() * 280;
      const z = -10 + Math.random() * 90;
      person.position.set(x, 4, z);

      this.root.add(person);
      this.people.push({
        mesh: person,
        speed: 8 + Math.random() * 8,
        dir: Math.random() > 0.5 ? 1 : -1,
        minX: -220,
        maxX: 90
      });
    }
  }

  getGroundHeightAt(worldPos) {
    if (!this.walkableMeshes.length) return null;

    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(worldPos.x, worldPos.y + 400, worldPos.z),
      new THREE.Vector3(0, -1, 0)
    );

    const hits = raycaster.intersectObjects(this.walkableMeshes, true);
    if (!hits.length) return null;
    return hits[0].point.y;
  }

  update(dt) {
    if (this.beaconLight) {
      const t = performance.now() * 0.004;
      this.beaconLight.intensity = 60 + Math.sin(t) * 40;
    }

    for (const p of this.people) {
      p.mesh.position.x += p.dir * p.speed * dt;
      if (p.mesh.position.x > p.maxX) {
        p.mesh.position.x = p.maxX;
        p.dir = -1;
      } else if (p.mesh.position.x < p.minX) {
        p.mesh.position.x = p.minX;
        p.dir = 1;
      }
      p.mesh.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }
}

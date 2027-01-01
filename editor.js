
export function setupEditor(THREE, scene, camera, renderer) {
  const status = document.getElementById("status");
  const command = document.getElementById("command");
  const objectType = document.getElementById("objectType");
  const selectedLabel = document.getElementById("selected");

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -4);

  const objects = [];
  let selected = null;
  let placing = false;
  let undoStack = [];
  let redoStack = [];

  function say(message) {
    status.textContent = message;
  }

  function saveHistory() {
    undoStack.push(objects.map(item => ({
      type: item.userData.kind,
      position: item.position.toArray()
    })));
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
        new THREE.MeshStandardMaterial({color: 0x76502e})
      );
      trunk.position.y = 32;
      group.add(trunk);

      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(48, 12, 10),
        new THREE.MeshStandardMaterial({color: colors.tree})
      );
      leaves.position.y = 95;
      group.add(leaves);
    } else if (type === "light") {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 7, 120, 8),
        new THREE.MeshStandardMaterial({color: 0x333333})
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
          new THREE.MeshBasicMaterial({color: 0xe53935})
        );
        crossV.position.set(0, height * 0.72, 62);
        group.add(crossV);

        const crossH = new THREE.Mesh(
          new THREE.BoxGeometry(55, 18, 5),
          new THREE.MeshBasicMaterial({color: 0xe53935})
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
    selectedLabel.textContent =
      "Selected: " + (obj ? obj.userData.kind : "Nothing");
  }

  function getGroundPoint(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const point = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(ground, point)) return point;
    return null;
  }

  renderer.domElement.addEventListener("click", event => {
    const point = getGroundPoint(event);
    if (!point) return;

    if (placing) {
      saveHistory();
      const obj = makeObject(objectType.value, point);
      selectObject(obj);
      say(objectType.value + " placed on map.");
      return;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(
      objects.flatMap(obj => obj.children), true
    );

    if (hits.length) {
      let obj = hits[0].object;
      while (obj.parent && !objects.includes(obj)) obj = obj.parent;
      selectObject(obj);
      say("Object selected.");
    } else {
      selectObject(null);
      say("Map location selected.");
    }
  });

  function runCommand(raw) {
    const text = raw.toLowerCase().trim();
    if (!text) return;

    if (
      text.includes("delete") ||
      text.includes("remove") ||
      text.includes("hatao") ||
      text.includes(" मिटाओ")
    ) {
      if (!selected) {
        say("Delete karne ke liye pehle object select karo.");
        return;
      }
      saveHistory();
      scene.remove(selected);
      objects.splice(objects.indexOf(selected), 1);
      selectObject(null);
      say("Selected object deleted.");
      return;
    }

    if (text.includes("save")) {
      saveMap();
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
      say(match[0] + " selected. Now click on the map to place it.");
      return;
    }

    say("Command abhi supported nahi hai. Object ka naam aur action likho.");
  }

  function saveMap() {
    const data = objects.map(obj => ({
      type: obj.userData.kind,
      position: obj.position.toArray()
    }));
    localStorage.setItem("baramati-editor-map", JSON.stringify(data));
    say("Map saved in this browser.");
  }

  function loadSaved() {
    const raw = localStorage.getItem("baramati-editor-map");
    if (!raw) return;

    try {
      JSON.parse(raw).forEach(item => {
        makeObject(item.type, new THREE.Vector3(...item.position));
      });
      say("Saved objects restored.");
    } catch {
      say("Saved map could not be loaded.");
    }
  }

  function restore(snapshot) {
    objects.forEach(obj => scene.remove(obj));
    objects.length = 0;
    selected = null;

    snapshot.forEach(item => {
      makeObject(item.type, new THREE.Vector3(...item.position));
    });

    selectObject(null);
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

  document.getElementById("placeMode").onclick = () => {
    placing = true;
    say("Placement enabled. Click the map.");
  };

  document.getElementById("selectMode").onclick = () => {
    placing = false;
    say("Select mode enabled.");
  };

  document.getElementById("save").onclick = saveMap;

  document.getElementById("undo").onclick = () => {
    if (!undoStack.length) return say("Nothing to undo.");
    redoStack.push(objects.map(obj => ({
      type: obj.userData.kind,
      position: obj.position.toArray()
    })));
    restore(undoStack.pop());
    say("Undo complete.");
  };

  document.getElementById("redo").onclick = () => {
    if (!redoStack.length) return say("Nothing to redo.");
    undoStack.push(objects.map(obj => ({
      type: obj.userData.kind,
      position: obj.position.toArray()
    })));
    restore(redoStack.pop());
    say("Redo complete.");
  };

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  const voiceButton = document.getElementById("voice");

  if (SpeechRecognition) {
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

    recognition.onerror = () => say("Voice recognition error. Try again.");
  } else {
    voiceButton.disabled = true;
    voiceButton.textContent = "Voice not supported in this browser";
  }

  loadSaved();
  say("Editor ready. Chat, voice and mouse controls enabled.");

  return { runCommand, saveMap };
}

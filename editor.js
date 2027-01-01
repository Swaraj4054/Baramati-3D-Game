```javascript
export function setupEditor(THREE, scene, camera, renderer) {
  const status = document.getElementById("status");
  const command = document.getElementById("command");
  const objectType = document.getElementById("objectType");
  const selectedLabel = document.getElementById("selected");

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const ground = new THREE.Plane(
    new THREE.Vector3(0, 1, 0),
    -4
  );

  const objects = [];

  let selected = null;
  let placing = false;

  let undoStack = [];
  let redoStack = [];

  // DRAG AND DROP VARIABLES
  let dragging = null;
  let dragStartSnapshot = null;
  let dragMoved = false;
  let downX = 0;
  let downY = 0;

  function say(message) {
    status.textContent = message;
  }

  // SAVE OBJECT POSITIONS FOR UNDO/REDO
  function snapshotObjects() {
    return objects.map(item => ({
      type: item.userData.kind,
      position: item.position.toArray()
    }));
  }

  function saveHistory(snapshot = snapshotObjects()) {
    undoStack.push(snapshot);

    if (undoStack.length > 30) {
      undoStack.shift();
    }

    redoStack = [];
  }

  // CREATE 3D OBJECT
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
        new THREE.MeshStandardMaterial({
          color: 0x76502e
        })
      );

      trunk.position.y = 32;
      group.add(trunk);

      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(48, 12, 10),
        new THREE.MeshStandardMaterial({
          color: colors.tree
        })
      );

      leaves.position.y = 95;
      group.add(leaves);

    } else if (type === "light") {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 7, 120, 8),
        new THREE.MeshStandardMaterial({
          color: 0x333333
        })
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

      // HOSPITAL RED CROSS
      if (type === "hospital") {
        const crossV = new THREE.Mesh(
          new THREE.BoxGeometry(18, 65, 5),
          new THREE.MeshBasicMaterial({
            color: 0xe53935
          })
        );

        crossV.position.set(0, height * 0.72, 62);
        group.add(crossV);

        const crossH = new THREE.Mesh(
          new THREE.BoxGeometry(55, 18, 5),
          new THREE.MeshBasicMaterial({
            color: 0xe53935
          })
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

  // SELECT OBJECT
  function selectObject(obj) {
    selected = obj;

    selectedLabel.textContent =
      "Selected: " +
      (obj ? obj.userData.kind : "Nothing");
  }

  // FIND MAP POSITION
  function getGroundPoint(event) {
    const rect = renderer.domElement.getBoundingClientRect();

    pointer.x =
      ((event.clientX - rect.left) / rect.width) * 2 - 1;

    pointer.y =
      -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const point = new THREE.Vector3();

    if (raycaster.ray.intersectPlane(ground, point)) {
      return point;
    }

    return null;
  }

  // FIND OBJECT UNDER MOUSE
  function findObjectAt(event) {
    const rect = renderer.domElement.getBoundingClientRect();

    pointer.x =
      ((event.clientX - rect.left) / rect.width) * 2 - 1;

    pointer.y =
      -((event.clientY - rect.top) / rect.height) * 2 + 1;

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

  // MOUSE DOWN: SELECT OR PLACE
  renderer.domElement.addEventListener(
    "pointerdown",
    event => {
      if (event.button !== 0) return;

      const point = getGroundPoint(event);

      if (!point) return;

      // PLACE OBJECT
      if (placing) {
        saveHistory();

        const obj = makeObject(
          objectType.value,
          point
        );

        selectObject(obj);

        placing = false;

        say(
          objectType.value +
          " placed. Select and drag to move."
        );

        return;
      }

      // SELECT EXISTING OBJECT
      const hitObject = findObjectAt(event);

      if (hitObject) {
        selectObject(hitObject);

        dragging = hitObject;
        dragStartSnapshot = snapshotObjects();
        dragMoved = false;

        downX = event.clientX;
        downY = event.clientY;

        renderer.domElement.setPointerCapture(
          event.pointerId
        );

        say("Object selected. Drag mouse to move.");

      } else {
        selectObject(null);
        say("Map location selected.");
      }
    }
  );

  // MOUSE MOVE: DRAG OBJECT
  renderer.domElement.addEventListener(
    "pointermove",
    event => {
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
    }
  );

  // FINISH DRAGGING
  function finishDrag(event) {
    if (!dragging) return;

    if (dragMoved) {
      saveHistory(dragStartSnapshot);

      say("Object moved. Click Save to keep changes.");
    }

    dragging = null;
    dragStartSnapshot = null;
    dragMoved = false;

    if (
      renderer.domElement.hasPointerCapture(
        event.pointerId
      )
    ) {
      renderer.domElement.releasePointerCapture(
        event.pointerId
      );
    }
  }

  renderer.domElement.addEventListener(
    "pointerup",
    finishDrag
  );

  renderer.domElement.addEventListener(
    "pointercancel",
    finishDrag
  );

  // DELETE OBJECT
  function deleteSelected() {
    if (!selected) {
      say("Pehle object select karo.");
      return;
    }

    saveHistory();

    scene.remove(selected);

    objects.splice(
      objects.indexOf(selected),
      1
    );

    selectObject(null);

    say("Object deleted.");
  }

  // CHAT COMMAND SYSTEM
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

    if (
      text.includes("save") ||
      text.includes("सेव")
    ) {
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

      say(
        match[0] +
        " selected. Now click on the map."
      );

      return;
    }

    say(
      "Command abhi supported nahi hai. Object ka naam likho."
    );
  }

  // SAVE MAP
  function saveMap() {
    const data = snapshotObjects();

    localStorage.setItem(
      "baramati-editor-map",
      JSON.stringify(data)
    );

    say("Map saved in this browser.");
  }

  // LOAD SAVED MAP
  function loadSaved() {
    const raw = localStorage.getItem(
      "baramati-editor-map"
    );

    if (!raw) return;

    try {
      JSON.parse(raw).forEach(item => {
        makeObject(
          item.type,
          new THREE.Vector3(...item.position)
        );
      });

      say("Saved objects restored.");

    } catch (error) {
      console.error(error);
      say("Saved map could not be loaded.");
    }
  }

  // RESTORE OBJECTS
  function restore(snapshot) {
    objects.forEach(obj => scene.remove(obj));

    objects.length = 0;

    selected = null;

    snapshot.forEach(item => {
      makeObject(
        item.type,
        new THREE.Vector3(...item.position)
      );
    });

    selectObject(null);
  }

  // SEND BUTTON
  document.getElementById("send").onclick = () => {
    runCommand(command.value);
    command.value = "";
  };

  // ENTER KEY
  command.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      runCommand(command.value);
      command.value = "";
    }
  });

  // PLACE MODE BUTTON
  document.getElementById("placeMode").onclick = () => {
    placing = true;
    say("Placement enabled. Click the map.");
  };

  // SELECT MODE BUTTON
  document.getElementById("selectMode").onclick = () => {
    placing = false;
    say("Select mode enabled.");
  };

  // SAVE BUTTON
  document.getElementById("save").onclick = saveMap;

  // UNDO BUTTON
  document.getElementById("undo").onclick = () => {
    if (!undoStack.length) {
      say("Nothing to undo.");
      return;
    }

    redoStack.push(snapshotObjects());

    restore(undoStack.pop());

    say("Undo complete.");
  };

  // REDO BUTTON
  document.getElementById("redo").onclick = () => {
    if (!redoStack.length) {
      say("Nothing to redo.");
      return;
    }

    undoStack.push(snapshotObjects());

    restore(redoStack.pop());

    say("Redo complete.");
  };

  // VOICE COMMAND SYSTEM
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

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
      const spoken =
        event.results[0][0].transcript;

      command.value = spoken;

      runCommand(spoken);
    };

    recognition.onerror = () => {
      say("Voice recognition error. Try again.");
    };

  } else {
    voiceButton.disabled = true;

    voiceButton.textContent =
      "Voice not supported in this browser";
  }

  // LOAD SAVED OBJECTS
  loadSaved();

  say(
    "Editor ready. Chat, voice and mouse controls enabled."
  );

  return {
    runCommand,
    saveMap
  };
}
```


export function createRoadMap(THREE, scene, onStatus = () => {}) {

  function load() {
    return new Promise((resolve, reject) => {

      onStatus("Loading original Baramati map...");

      const loader = new THREE.TextureLoader();

      loader.load(
        "./Gemini_Generated_Image_cad98d3342762b59.png",

        (texture) => {

          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 8;

          const width = 12000;
          const height =
            width * texture.image.height / texture.image.width;

          // 3D platform base
          const base = new THREE.Mesh(
            new THREE.BoxGeometry(width + 100, 100, height + 100),
            new THREE.MeshStandardMaterial({
              color: 0x777777,
              roughness: 0.9
            })
          );

          base.position.y = -55;
          scene.add(base);

          // Original map image
          const map = new THREE.Mesh(
            new THREE.PlaneGeometry(width, height),
            new THREE.MeshBasicMaterial({
              map: texture,
              side: THREE.DoubleSide
            })
          );

          map.rotation.x = -Math.PI / 2;
          map.position.y = 1;
          scene.add(map);

          onStatus("3D Baramati map loaded!");

          resolve({
            roads: 0,
            junctions: 0
          });
        },

        undefined,

        (error) => {
          onStatus("Map image loading failed!");
          reject(error);
        }
      );

    });
  }

  return { load };
}

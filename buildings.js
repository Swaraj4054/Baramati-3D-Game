export function createRoadMap(THREE, scene, onStatus = () => {}) {
  function load() {
    return new Promise((resolve, reject) => {
      onStatus("Tracing orange roads from original map...");

      const loader = new THREE.TextureLoader();

      loader.load(
        "./Gemini_Generated_Image_cad98d3342762b59.png",
        (mapTexture) => {
          try {
            mapTexture.colorSpace = THREE.SRGBColorSpace;
            mapTexture.anisotropy = 8;

            const image = mapTexture.image;
            const imageW = image.width;
            const imageH = image.height;

            const worldW = 18000;
            const worldH = worldW * imageH / imageW;

            // Ground base
            const base = new THREE.Mesh(
              new THREE.BoxGeometry(worldW + 100, 100, worldH + 100),
              new THREE.MeshStandardMaterial({
                color: 0x777777,
                roughness: 0.95
              })
            );

            base.position.y = -55;
            scene.add(base);

            // Original map
            const map = new THREE.Mesh(
              new THREE.PlaneGeometry(worldW, worldH),
              new THREE.MeshBasicMaterial({
                map: mapTexture,
                side: THREE.DoubleSide
              })
            );

            map.rotation.x = -Math.PI / 2;
            map.position.y = 1;
            map.renderOrder = 1;
            scene.add(map);

            // Read original image pixels
            const canvas = document.createElement("canvas");
            canvas.width = imageW;
            canvas.height = imageH;

            const ctx = canvas.getContext("2d", {
              willReadFrequently: true
            });

            ctx.drawImage(image, 0, 0, imageW, imageH);

            const source = ctx.getImageData(
              0, 0, imageW, imageH
            );

            const src = source.data;
            const mask = new Uint8Array(imageW * imageH);

            // Detect orange roads
            for (let i = 0, p = 0; i < src.length; i += 4, p++) {
              const r = src[i];
              const g = src[i + 1];
              const b = src[i + 2];

              if (
                r > 145 &&
                g > 55 &&
                g < 205 &&
                b < 135 &&
                r > g * 1.22 &&
                g > b * 1.12 &&
                r - b > 65
              ) {
                mask[p] = 1;
              }
            }

            // Expand road edges to cover orange completely
            const radius = 4;
            const expanded = new Uint8Array(mask.length);

            for (let y = 0; y < imageH; y++) {
              for (let x = 0; x < imageW; x++) {
                const p = y * imageW + x;

                if (!mask[p]) continue;

                for (let oy = -radius; oy <= radius; oy++) {
                  const yy = y + oy;

                  if (yy < 0 || yy >= imageH) continue;

                  for (let ox = -radius; ox <= radius; ox++) {
                    const xx = x + ox;

                    if (xx < 0 || xx >= imageW) continue;

                    if (ox * ox + oy * oy <= radius * radius) {
                      expanded[yy * imageW + xx] = 1;
                    }
                  }
                }
              }
            }

            // Asphalt texture with transparency outside roads
            const roadPixels = ctx.createImageData(
              imageW, imageH
            );

            let roadPixelCount = 0;

            for (let p = 0; p < expanded.length; p++) {
              if (!expanded[p]) continue;

              const i = p * 4;

              roadPixels.data[i] = 48;
              roadPixels.data[i + 1] = 52;
              roadPixels.data[i + 2] = 58;
              roadPixels.data[i + 3] = 255;

              roadPixelCount++;
            }

            ctx.putImageData(roadPixels, 0, 0);

            const roadTexture = new THREE.CanvasTexture(canvas);
            roadTexture.colorSpace = THREE.SRGBColorSpace;
            roadTexture.anisotropy = 8;
            roadTexture.needsUpdate = true;

            // Exact road overlay
            const roadOverlay = new THREE.Mesh(
              new THREE.PlaneGeometry(worldW, worldH),
              new THREE.MeshBasicMaterial({
                map: roadTexture,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide
              })
            );

            roadOverlay.rotation.x = -Math.PI / 2;
            roadOverlay.position.y = 3;
            roadOverlay.renderOrder = 2;

            scene.add(roadOverlay);

            // Helper: convert normalized image coords (u: 0..1 left->right, v: 0..1 top->bottom) to world (x, z)
            const uvToWorld = (u, v, y = 3) => ({
              x: (u - 0.5) * worldW,
              y,
              z: (v - 0.5) * worldH
            });

            // Baramati Airport / Aviation Academy approx anchor (top-right / NE of map)
            const airportAnchor = uvToWorld(0.90, 0.24, 3);

            onStatus("Orange roads traced successfully!");

            resolve({
              roads: 1,
              detectedRoadPixels: roadPixelCount,
              worldW,
              worldH,
              uvToWorld,
              airportAnchor
            });

          } catch (error) {
            onStatus("Road tracing failed!");
            reject(error);
          }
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

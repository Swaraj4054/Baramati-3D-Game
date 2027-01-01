
export function createRoadMap(THREE, scene, onStatus = () => {}) {

  function load() {
    return new Promise((resolve, reject) => {

      onStatus("Loading Baramati 3D roads...");

      const loader = new THREE.TextureLoader();

      loader.load(
        "./Gemini_Generated_Image_cad98d3342762b59.png",

        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 8;

          const imageW = texture.image.width;
          const imageH = texture.image.height;
          const worldW = 12000;
          const worldH = worldW * imageH / imageW;

          const sx = worldW / imageW;
          const sz = worldH / imageH;

          const toWorld = ([px, py]) => new THREE.Vector3(
            (px - imageW / 2) * sx,
            9,
            (imageH / 2 - py) * sz
          );

          // Ground base
          const base = new THREE.Mesh(
            new THREE.BoxGeometry(worldW + 100, 100, worldH + 100),
            new THREE.MeshStandardMaterial({
              color: 0x777777,
              roughness: 0.9
            })
          );

          base.position.y = -55;
          scene.add(base);

          // Original Baramati map image
          const map = new THREE.Mesh(
            new THREE.PlaneGeometry(worldW, worldH),
            new THREE.MeshBasicMaterial({
              map: texture,
              side: THREE.DoubleSide
            })
          );

          map.rotation.x = -Math.PI / 2;
          map.position.y = 1;
          scene.add(map);

          const asphalt = new THREE.MeshStandardMaterial({
            color: 0x34383d,
            roughness: 0.96
          });

          const centerMat = new THREE.MeshBasicMaterial({
            color: 0xf6d65b
          });

          // Road geometry
          function ribbon(points, width, material) {
            const pts = points.map(toWorld);
            const left = [];
            const right = [];

            for (let i = 0; i < pts.length; i++) {
              const before = pts[Math.max(0, i - 1)];
              const after = pts[Math.min(pts.length - 1, i + 1)];

              const dx = after.x - before.x;
              const dz = after.z - before.z;
              const len = Math.hypot(dx, dz) || 1;

              const ox = (-dz / len) * width / 2;
              const oz = (dx / len) * width / 2;

              left.push([
                pts[i].x + ox,
                pts[i].z + oz
              ]);

              right.push([
                pts[i].x - ox,
                pts[i].z - oz
              ]);
            }

            const vertices = [];

            for (let i = 0; i < pts.length; i++) {
              vertices.push(
                left[i][0], 10, left[i][1],
                right[i][0], 10, right[i][1]
              );
            }

            const indices = [];

            for (let i = 0; i < pts.length - 1; i++) {
              const a = i * 2;

              indices.push(
                a, a + 1, a + 2,
                a + 1, a + 3, a + 2
              );
            }

            const geometry = new THREE.BufferGeometry();

            geometry.setAttribute(
              "position",
              new THREE.Float32BufferAttribute(vertices, 3)
            );

            geometry.setIndex(indices);
            geometry.computeVertexNormals();

            const mesh = new THREE.Mesh(geometry, material);
            mesh.renderOrder = 2;
            scene.add(mesh);
          }

          // Dashed center marking
          function dashed(points) {
            const pts = points.map(toWorld);

            for (let i = 0; i < pts.length - 1; i++) {
              const a = pts[i];
              const b = pts[i + 1];

              const dx = b.x - a.x;
              const dz = b.z - a.z;
              const len = Math.hypot(dx, dz);

              const ux = dx / (len || 1);
              const uz = dz / (len || 1);

              for (let d = 0; d < len; d += 123) {
                const e = Math.min(len, d + 75);

                const midX = a.x + ux * (d + e) / 2;
                const midZ = a.z + uz * (d + e) / 2;

                const line = new THREE.Mesh(
                  new THREE.PlaneGeometry(e - d, 5),
                  centerMat
                );

                line.rotation.x = -Math.PI / 2;
                line.rotation.z = -Math.atan2(dz, dx);

                line.position.set(midX, 12, midZ);
                line.renderOrder = 3;
                scene.add(line);
              }
            }
          }

          // Main orange roads: 4 lanes
          const mainRoads = [
            [[90,15],[180,85],[270,135],[365,190],[465,250],[510,270]],
            [[465,250],[480,215],[520,180],[590,160],[675,155],[755,165],[825,200],[900,240],[970,275]],
            [[470,250],[445,315],[425,385],[385,415],[300,435],[220,455],[150,475],[70,500],[0,515]],
            [[420,390],[500,375],[585,355],[665,350],[745,370],[830,395],[920,430],[1010,470],[1100,535],[1245,650]],
            [[775,165],[760,235],[740,315],[720,390],[700,470],[675,550],[650,630],[610,740]],
            [[970,275],[970,350],[970,425],[950,485],[930,515],[900,545],[850,575],[790,610],[720,645],[650,665],[580,660],[520,645]],
            [[970,275],[1035,330],[1100,365],[1180,365],[1260,350],[1344,330]],
            [[900,545],[950,600],[1000,650],[1060,700],[1120,740]],
            [[850,575],[900,650],[930,710],[950,756]],
            [[380,415],[400,490],[420,555],[480,610],[550,655],[610,690]],
            [[260,135],[330,175],[400,215],[465,250]],
            [[570,355],[610,395],[670,430],[740,455],[820,480],[900,510]],
            [[1100,535],[1150,575],[1200,615],[1260,660],[1320,705]]
          ];

          mainRoads.forEach(points => {
            ribbon(points, 150, asphalt);
            dashed(points);
          });

          // Small white roads: 2 lanes
          const localRoads = [
            [[475,105],[500,175],[520,250],[535,325],[555,400],[580,475],[610,550]],
            [[525,105],[550,180],[570,250],[590,325],[615,400],[645,475],[675,545]],
            [[600,95],[620,170],[640,245],[660,320],[680,395],[705,470]],
            [[680,105],[700,180],[715,250],[730,325],[750,400],[775,475]],
            [[820,100],[805,175],[790,250],[775,325],[760,400],[745,475]],
            [[880,100],[860,175],[845,250],[830,325],[815,400],[800,475]],
            [[300,250],[380,270],[460,290],[540,305],[620,320],[700,335]],
            [[290,315],[375,330],[460,345],[545,360],[630,375],[715,390]],
            [[280,370],[360,385],[440,400],[520,415],[600,430],[680,445]],
            [[300,470],[365,455],[430,445],[500,445],[570,455],[640,470]],
            [[340,520],[410,500],[480,490],[550,495],[620,510],[690,530]],
            [[500,230],[570,220],[640,220],[710,230],[780,245],[850,265]],
            [[520,275],[590,265],[660,270],[730,285],[800,305],[865,325]],
            [[540,330],[610,320],[680,325],[750,340],[820,360],[890,385]],
            [[590,405],[650,395],[710,405],[770,425],[830,450],[885,475]],
            [[650,500],[710,490],[770,500],[825,520],[875,545]],
            [[720,560],[770,550],[820,555],[870,575],[920,600]],
            [[1000,180],[1040,230],[1080,280],[1120,325]],
            [[1040,410],[1080,450],[1120,490],[1160,530],[1200,570]],
            [[1120,120],[1090,190],[1060,260],[1030,330]],
            [[150,250],[220,280],[280,315],[320,355]],
            [[120,330],[200,350],[280,370],[350,390]],
            [[100,560],[180,550],[260,540],[340,530]],
            [[420,600],[480,570],[540,550],[600,540]],
            [[500,700],[530,650],[560,600],[590,550]]
          ];

          localRoads.forEach(points => {
            ribbon(points, 76, asphalt);
          });

          onStatus("Baramati 3D roads loaded!");

          resolve({
            roads: mainRoads.length + localRoads.length,
            junctions: 12
          });
        },

        undefined,

        error => {
          onStatus("Map image loading failed!");
          reject(error);
        }
      );
    });
  }

  return { load };
}

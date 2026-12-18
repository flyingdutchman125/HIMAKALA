import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  DoubleSide,
  WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const CAMPUS_FRONT_ANGLE = -0.31;

function hipRoof(width: number, depth: number, ridge: number, height: number) {
  const x = width / 2;
  const z = depth / 2;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([
    -x, 0, z, x, 0, z, x, 0, -z, -x, 0, -z,
    -ridge / 2, height, 0, ridge / 2, height, 0,
  ], 3));
  geometry.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 5, 2, 3, 4, 2, 4, 5, 3, 0, 4]);
  const roof = geometry.toNonIndexed();
  geometry.dispose();
  roof.computeVertexNormals();
  return roof;
}

function buildCampus(group: Group, material: (hex: number) => MeshLambertMaterial) {
  const geometryByColor = new Map<number, BufferGeometry[]>();

  function add(geometry: BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const vertices = geometry.index ? geometry.toNonIndexed() : geometry;
    if (vertices !== geometry) geometry.dispose();
    vertices.deleteAttribute("uv");
    vertices.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const batch = geometryByColor.get(color) ?? [];
    batch.push(vertices);
    geometryByColor.set(color, batch);
  }

  function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number) {
    add(new BoxGeometry(w, h, d), color, x, y, z);
  }

  function roof(w: number, d: number, ridge: number, h: number, x: number, y: number, z: number) {
    add(hipRoof(w, d, ridge, h), 0xbc5939, x, y, z);
    box(ridge, 0.075, 0.105, x, y + h, z, 0x9a452f);
    for (let row = 1; row < 13; row++) {
      const level = row / 13;
      const tileWidth = w + (ridge - w) * level;
      for (const side of [-1, 1]) {
        box(tileWidth, 0.028, 0.045, x, y + h * level + 0.015, z + side * (d / 2) * (1 - level), 0xd37752);
      }
    }
  }

  // Potongan tanah dan kolam di sisi depan.
  box(16.4, 0.64, 11.1, 0, -0.45, 0, 0x715746);
  box(16.45, 0.18, 11.15, 0, -0.13, 0, 0x858b55);
  box(16.35, 0.12, 7.4, 0, 0, -1.85, 0x65884a);
  box(15.65, 0.05, 3.45, 0, -0.035, 3.66, 0x377c76);
  box(16.4, 0.1, 0.28, 0, 0, 5.45, 0x729458);
  for (let i = 0; i < 32; i++) {
    const x = -7.8 + i * 0.5;
    const size = 0.13 + (i % 4) * 0.028;
    add(new DodecahedronGeometry(size), i % 3 === 0 ? 0x988d75 : 0xaf9f82,
      x, 0.045, 1.88 + Math.sin(i * 2.4) * 0.14, i, 0.3);
  }

  const x = -0.75;
  const z = -2.05;
  const front = z + 2.1;
  const rear = z - 2.1;
  const slate = 0x66727b;
  const cement = 0xb8b1a3;
  const trim = 0x8c9894;
  const glass = 0x283c48;

  box(8.85, 0.34, 4.65, x, 0.22, z, 0x9d9e91);
  box(8.45, 3.5, 4.2, x, 2.12, z, cement);
  box(8.85, 0.22, 4.55, x, 3.9, z, slate);
  box(9.15, 0.14, 4.85, x, 4.06, z, trim);
  box(9.24, 0.08, 4.91, x, 4.17, z, 0xbfc0b4);
  roof(8.95, 4.68, 2.55, 1.86, x, 4.22, z);

  for (const position of [-4.0, -2.68, -1.45, 1.45, 2.68, 4.0]) {
    for (const side of [front, rear]) {
      box(0.34, 3.28, 0.18, x + position, 2.15, side, slate);
    }
  }

  for (const position of [-3.45, -2.12, -0.75, 0, 0.75, 2.12, 3.45]) {
    for (const offset of [-0.15, 0.15]) {
      box(0.19, 0.72, 0.035, x + position + offset, 3.02, front + 0.02, glass);
      box(0.19, 0.72, 0.035, x + position + offset, 3.02, rear - 0.02, glass);
    }
  }

  for (const direction of [-1, 1]) {
    const side = x + direction * 4.24;
    for (const offset of [-1.52, 0, 1.52]) {
      box(0.15, 3.22, 0.24, side, 2.17, z + offset, slate);
    }
    for (const offset of [-1.0, -0.63, 0.63, 1.0]) {
      box(0.035, 0.77, 0.24, side + direction * 0.07, 2.94, z + offset, glass);
    }
    for (const offset of [2.45, 3.35]) {
      box(0.44, 1.04, 0.06, x + direction * offset, 1.18, front + 0.035, glass);
    }
  }

  box(3.62, 0.22, 1.68, x, 0.43, front + 0.66, 0xb3b0a2);
  box(4.93, 0.19, 1.54, x, 2.54, front + 0.68, trim);
  box(5.04, 0.075, 1.62, x, 2.66, front + 0.68, 0xc4c4b6);
  box(1.63, 1.76, 0.055, x, 1.43, front + 0.037, glass);
  box(0.065, 1.7, 0.05, x, 1.43, front + 0.083, trim);
  for (const offset of [-1.88, 1.88]) {
    box(0.31, 2.03, 0.32, x + offset, 1.41, front + 1.17, slate);
  }
  for (let step = 0; step < 3; step++) {
    box(2.46 + step * 0.13, 0.1, 0.38, x, 0.33 - step * 0.1, front + 1.52 + step * 0.14, cement);
  }

  // Paviliun kanan dan vegetasi di tepi kolam.
  box(1.95, 0.14, 1.63, 5.58, 0.16, -0.98, 0xabaaa0);
  for (const dx of [-0.66, 0.66]) {
    for (const dz of [-0.5, 0.5]) {
      box(0.19, 1.64, 0.19, 5.58 + dx, 0.99, -0.98 + dz, 0xc5bb9d);
    }
  }
  box(2.02, 0.12, 1.72, 5.58, 1.85, -0.98, trim);
  roof(1.92, 1.62, 0.55, 0.7, 5.58, 1.94, -0.98);

  for (const [tx, tz, height] of [[-6.77, -0.95, 2.9], [-5.82, -2.5, 3.38], [6.95, -2.75, 2.71], [-6.0, -4.3, 2.54]]) {
    add(new CylinderGeometry(0.07, 0.125, height, 6), 0x74634c, tx, height / 2, tz);
    for (let index = 0; index < 7; index++) {
      const angle = index * (Math.PI * 2 / 7);
      const leaf = new DodecahedronGeometry(1).scale(0.26, 0.16, 0.86);
      add(leaf, index % 2 ? 0x54814c : 0x729b4c,
        tx + Math.sin(angle) * 0.58, height + 0.13, tz + Math.cos(angle) * 0.58, 0, angle);
    }
  }

  for (const [tx, tz, height] of [[-6.6, -3.95, 1.55], [6.65, 0.1, 1.25], [4.75, -4.25, 1.5], [-4.9, 0.76, 1.08]]) {
    add(new CylinderGeometry(0.045, 0.085, height, 6), 0x75644c, tx, height / 2, tz);
    add(new DodecahedronGeometry(height * 0.41), 0x557c46, tx, height, tz, 0.2, 0.4);
    add(new DodecahedronGeometry(height * 0.31), 0x75934d, tx - 0.22, height + 0.32, tz, 0.4);
  }

  for (let i = 0; i < 25; i++) {
    const x = -7.5 + i * 0.625;
    if (x > -2.0 && x < 1.0) continue;
    const size = 0.16 + 0.075 * (i % 4);
    add(new DodecahedronGeometry(size), i % 2 ? 0x426e4b : 0x8a9d52, x, size * 0.56, 1.59 + 0.12 * Math.sin(i));
  }

  add(new CylinderGeometry(0.023, 0.03, 4.6, 8), 0xdbdad0, -3.06, 2.3, 1.17);
  add(new DodecahedronGeometry(0.062), 0xd4aa66, -3.06, 4.64, 1.17);

  for (const [color, geometries] of geometryByColor) {
    const mesh = new Mesh(mergeGeometries(geometries), material(color));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
}

export function createCampusScene(host: HTMLElement) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new OrthographicCamera(-10, 10, 8, -8, 0.1, 70);
  camera.position.set(0, 12.9, 23);
  camera.lookAt(0, 2.1, 0);
  scene.add(new HemisphereLight(0xf5fbff, 0x9f947a, 2.1));
  const sun = new DirectionalLight(0xffe4bd, 2.0);
  sun.position.set(-6, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 36 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  const materials = new Map<number, MeshLambertMaterial>();
  function material(color: number) {
    const existing = materials.get(color);
    if (existing) return existing;
    const created = new MeshLambertMaterial({ color: new Color(color) });
    materials.set(color, created);
    return created;
  }

  const campus = new Group();
  scene.add(campus);
  buildCampus(campus, material);

  const flag = new Group();
  flag.position.set(-3.03, 4.48, 1.17);
  campus.add(flag);
  const flagStrips = [0xcc4137, 0xfbf7ef].map((color, index) => {
    const geometry = new PlaneGeometry(0.78, 0.22, 12);
    geometry.translate(0.39, -0.11 - index * 0.22, 0);
    // The back of the fabric remains visible as the camera turns.
    const fabric = new MeshLambertMaterial({ color, side: DoubleSide });
    flag.add(new Mesh(geometry, fabric));
    return geometry;
  });

  const cloudGeometry = new DodecahedronGeometry(1);
  const clouds = [
    { x: -6.9, y: 6.65, z: -4.7, scale: 0.83 },
    { x: 6.25, y: 7.15, z: -5.7, scale: 0.63 },
  ].map(({ x, y, z, scale }) => {
    const shape = new Group();
    shape.position.set(x, y, z);
    shape.scale.setScalar(scale);
    for (const [dx, dy, width] of [[-0.7, 0, 0.66], [0, 0.16, 0.86], [0.83, -0.07, 0.72]]) {
      const puff = new Mesh(cloudGeometry, material(0xeef5fb));
      puff.position.set(dx, dy, 0);
      puff.scale.set(width, 0.34 + dy, 0.48);
      shape.add(puff);
    }
    scene.add(shape);
    return { shape, x };
  });

  const rippleGeometry = new BoxGeometry(1, 0.009, 0.024);
  const ripples = Array.from({ length: 14 }, (_, index) => {
    const mesh = new Mesh(rippleGeometry, material(index % 3 ? 0x6da39b : 0x91b5a5));
    mesh.position.set(-6.7 + (index % 7) * 2.18, 0.005, 2.44 + (index % 4) * 0.72);
    campus.add(mesh);
    return { mesh, width: 0.32 + (index % 5) * 0.22 };
  });

  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(6.65, 10.45 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function draw(angle: number, seconds: number) {
    if (campus.rotation.y !== angle || seconds === 0) renderer.shadowMap.needsUpdate = true;
    campus.rotation.y = angle;
    for (const geometry of flagStrips) {
      const vertices = geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i);
        vertices.setZ(i, x * 0.18 * Math.sin(x * 11 - seconds * 4));
      }
      vertices.needsUpdate = true;
      geometry.computeVertexNormals();
    }

    ripples.forEach(({ mesh, width }, index) => {
      mesh.scale.x = width * (1 + 0.38 * Math.sin(seconds * 1.7 + index));
      mesh.position.z = 2.44 + (index % 4) * 0.72 + Math.sin(seconds + index) * 0.09;
    });
    clouds.forEach(({ shape, x }, index) => {
      shape.position.x = x + Math.sin(seconds * 0.28 + index) * 1.1;
    });
    renderer.render(scene, camera);
  }

  function destroy() {
    const geometries = new Set<BufferGeometry>();
    const usedMaterials = new Set<MeshLambertMaterial>();
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      geometries.add(object.geometry);
      usedMaterials.add(object.material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of usedMaterials) material.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { canvas: renderer.domElement, resize, draw, destroy };
}

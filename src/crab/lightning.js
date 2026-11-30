import * as THREE from 'three';

const BOLT_SEGMENTS = 22;
const BOLT_TOP = 70;
const BOLT_WIDTH = 0.45;
const BOLT_SECONDS = 0.32;
const BRANCH_SEGMENTS = 8;

function jaggedPath(from, to, segments, roughness) {
  const points = [];
  for (let index = 0; index <= segments; index++) {
    const share = index / segments;
    const point = from.clone().lerp(to, share);
    if (index > 0 && index < segments) {
      const wander = roughness * Math.sin(share * Math.PI);
      point.x += (Math.random() - 0.5) * wander;
      point.z += (Math.random() - 0.5) * wander;
      point.y += (Math.random() - 0.5) * wander * 0.3;
    }
    points.push(point);
  }
  return points;
}

function ribbon(points, width, camera, positions, offset) {
  const side = new THREE.Vector3();
  const along = new THREE.Vector3();
  const toCamera = new THREE.Vector3();
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    along.subVectors(points[Math.min(index + 1, points.length - 1)], points[Math.max(index - 1, 0)]).normalize();
    toCamera.subVectors(camera.position, point).normalize();
    side.crossVectors(along, toCamera).normalize().multiplyScalar(width * (1 - (index / points.length) * 0.5));
    positions.setXYZ(offset + index * 2, point.x - side.x, point.y - side.y, point.z - side.z);
    positions.setXYZ(offset + index * 2 + 1, point.x + side.x, point.y + side.y, point.z + side.z);
  }
}

function ribbonIndices(count, offset, indices) {
  for (let index = 0; index < count - 1; index++) {
    const first = offset + index * 2;
    indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
}

export function createLightning(scene) {
  const vertexCount = (BOLT_SEGMENTS + 1 + BRANCH_SEGMENTS + 1) * 2;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(vertexCount * 3), 3);
  geometry.setAttribute('position', positions);
  const indices = [];
  ribbonIndices(BOLT_SEGMENTS + 1, 0, indices);
  ribbonIndices(BRANCH_SEGMENTS + 1, (BOLT_SEGMENTS + 1) * 2, indices);
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.4, 4.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  const bolt = new THREE.Mesh(geometry, material);
  bolt.frustumCulled = false;
  bolt.visible = false;
  bolt.renderOrder = 7;
  scene.add(bolt);
  const state = { flash: 0, boltAge: Infinity };

  function strike(target, camera) {
    const top = new THREE.Vector3(target.x + (Math.random() - 0.5) * 30, target.y + BOLT_TOP, target.z - 10 - Math.random() * 20);
    const main = jaggedPath(top, target, BOLT_SEGMENTS, 9);
    const forkFrom = main[Math.floor(BOLT_SEGMENTS * (0.3 + Math.random() * 0.3))];
    const forkTo = forkFrom.clone().add(new THREE.Vector3((Math.random() - 0.5) * 24, -14 - Math.random() * 10, (Math.random() - 0.5) * 12));
    ribbon(main, BOLT_WIDTH, camera, positions, 0);
    ribbon(jaggedPath(forkFrom, forkTo, BRANCH_SEGMENTS, 5), BOLT_WIDTH * 0.5, camera, positions, (BOLT_SEGMENTS + 1) * 2);
    positions.needsUpdate = true;
    bolt.visible = true;
    state.boltAge = 0;
    state.flash = 1;
  }

  function update(deltaTime) {
    state.boltAge += deltaTime;
    state.flash = Math.max(0, state.flash - deltaTime / 0.45);
    const flicker = state.boltAge < BOLT_SECONDS ? (Math.sin(state.boltAge * 70) > -0.3 ? 1 : 0.25) : 0;
    bolt.visible = flicker > 0;
    material.opacity = flicker;
  }

  return { state, strike, update };
}

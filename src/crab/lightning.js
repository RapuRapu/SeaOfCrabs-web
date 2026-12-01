import * as THREE from 'three';

const BOLT_SEGMENTS = 30;
const BOLT_TOP = 60;
const CORE_WIDTH = 0.6;
const GLOW_WIDTH = 2.0;
const BOLT_SECONDS = 0.38;
const BRANCH_SEGMENTS = 8;
const IMPACT_GLOW_RADIUS = 7;
const SCORCH_RADIUS = 1.8;
const SCORCH_SECONDS = 25;
const FLASH_SECONDS = 0.6;

function jaggedPath(from, to, segments, roughness) {
  const points = [];
  for (let index = 0; index <= segments; index++) {
    const share = index / segments;
    const point = from.clone().lerp(to, share);
    if (index > 0 && index < segments) {
      const wander = roughness * (0.35 + 0.65 * Math.sin(share * Math.PI)) * (index === segments - 1 ? 0.3 : 1);
      point.x += (Math.random() - 0.5) * wander;
      point.z += (Math.random() - 0.5) * wander;
      point.y += (Math.random() - 0.5) * wander * 0.3;
    }
    points.push(point);
  }
  return points;
}

function writeRibbon(points, width, camera, positions, offset) {
  const side = new THREE.Vector3();
  const along = new THREE.Vector3();
  const toCamera = new THREE.Vector3();
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    along.subVectors(points[Math.min(index + 1, points.length - 1)], points[Math.max(index - 1, 0)]).normalize();
    toCamera.subVectors(camera.position, point).normalize();
    side.crossVectors(along, toCamera).normalize().multiplyScalar(width * (1 - (index / points.length) * 0.4));
    positions.setXYZ(offset + index * 2, point.x - side.x, point.y - side.y, point.z - side.z);
    positions.setXYZ(offset + index * 2 + 1, point.x + side.x, point.y + side.y, point.z + side.z);
  }
}

function ribbonMesh(material, renderOrder) {
  const vertexCount = (BOLT_SEGMENTS + 1 + BRANCH_SEGMENTS + 1) * 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(vertexCount * 3), 3));
  const indices = [];
  const addStrip = (count, offset) => {
    for (let index = 0; index < count - 1; index++) {
      const first = offset + index * 2;
      indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  };
  addStrip(BOLT_SEGMENTS + 1, 0);
  addStrip(BRANCH_SEGMENTS + 1, (BOLT_SEGMENTS + 1) * 2);
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

function radialTexture(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function groundDisc(texture, radius, blending, renderOrder) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending, fog: false }));
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

export function createLightning(scene) {
  const core = ribbonMesh(new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 7), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }), 8);
  const glow = ribbonMesh(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.0, 1.8), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }), 7);
  const impact = groundDisc(radialTexture('rgba(255,255,255,1)', 'rgba(160,180,255,0)'), IMPACT_GLOW_RADIUS, THREE.AdditiveBlending, 7);
  const scorch = groundDisc(radialTexture('rgba(20,14,10,0.85)', 'rgba(20,14,10,0)'), SCORCH_RADIUS, THREE.NormalBlending, 3);
  scene.add(core, glow, impact, scorch);
  const state = { flash: 0, boltAge: Infinity, scorchAge: Infinity };

  function strike(target, camera) {
    const top = new THREE.Vector3(target.x + (Math.random() - 0.5) * 24, target.y + BOLT_TOP, target.z - 4 + Math.random() * 10);
    const main = jaggedPath(top, target, BOLT_SEGMENTS, 5);
    const forkFrom = main[Math.floor(BOLT_SEGMENTS * (0.25 + Math.random() * 0.3))];
    const forkTo = forkFrom.clone().add(new THREE.Vector3((Math.random() - 0.5) * 22, -12 - Math.random() * 10, (Math.random() - 0.5) * 10));
    const fork = jaggedPath(forkFrom, forkTo, BRANCH_SEGMENTS, 5);
    for (const [mesh, width] of [[core, CORE_WIDTH], [glow, GLOW_WIDTH]]) {
      const positions = mesh.geometry.attributes.position;
      writeRibbon(main, width, camera, positions, 0);
      writeRibbon(fork, width * 0.55, camera, positions, (BOLT_SEGMENTS + 1) * 2);
      positions.needsUpdate = true;
    }
    impact.position.set(target.x, target.y + 0.15, target.z);
    scorch.position.set(target.x, target.y + 0.04, target.z);
    state.boltAge = 0;
    state.scorchAge = 0;
    state.flash = 1;
  }

  function update(deltaTime) {
    state.boltAge += deltaTime;
    state.scorchAge += deltaTime;
    state.flash = Math.max(0, state.flash - deltaTime / FLASH_SECONDS);
    const restrike = state.boltAge < BOLT_SECONDS && (state.boltAge < 0.08 || (state.boltAge > 0.14 && state.boltAge < 0.22) || state.boltAge > 0.3);
    core.visible = glow.visible = restrike;
    impact.visible = state.boltAge < BOLT_SECONDS + 0.25;
    impact.material.opacity = Math.max(0, 1 - state.boltAge / (BOLT_SECONDS + 0.25));
    scorch.visible = state.scorchAge < SCORCH_SECONDS;
    scorch.material.opacity = 1 - THREE.MathUtils.smoothstep(state.scorchAge, SCORCH_SECONDS * 0.6, SCORCH_SECONDS);
  }

  return { state, strike, update };
}

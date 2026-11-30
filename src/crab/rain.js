import * as THREE from 'three';

const DROP_COUNT = 1600;
const BOX_RADIUS = 34;
const BOX_HEIGHT = 30;
const FALL_SPEED = 24;
const DROP_LENGTH = 0.9;
const DROP_WIDTH = 0.035;

const RAIN_VERTEX_GLSL = /* glsl */ `
attribute vec3 aDrop;
uniform float uTime;
uniform vec3 uCenter;
uniform vec2 uWindSlant;
uniform float uAmount;
varying float vFade;
void main() {
  float fall = fract(aDrop.z + uTime * ${(FALL_SPEED / BOX_HEIGHT).toFixed(4)});
  vec2 local = aDrop.xy * ${BOX_RADIUS.toFixed(1)};
  vec3 head = vec3(uCenter.x + local.x, uCenter.y + ${BOX_HEIGHT.toFixed(1)} * (1.0 - fall) - 4.0, uCenter.z + local.y);
  head.xz += uWindSlant * (1.0 - fall) * 6.0;
  vec3 along = normalize(vec3(uWindSlant.x * 0.45, -1.0, uWindSlant.y * 0.45));
  vec3 toCamera = normalize(cameraPosition - head);
  vec3 side = normalize(cross(along, toCamera)) * ${DROP_WIDTH.toFixed(3)};
  vec3 world = head + along * position.y * ${DROP_LENGTH.toFixed(2)} * (0.6 + uAmount * 0.6) + side * position.x;
  float visible = step(fract(aDrop.z * 7.31), uAmount);
  vFade = visible * (1.0 - smoothstep(0.75, 1.0, length(aDrop.xy)));
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const RAIN_FRAGMENT_GLSL = /* glsl */ `
uniform vec3 uLightLevel;
varying float vFade;
void main() {
  if (vFade < 0.01) discard;
  gl_FragColor = vec4(vec3(0.78, 0.84, 0.9) * uLightLevel, 0.32 * vFade);
}`;

export function createRain(scene, lightLevel) {
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  base.setIndex([0, 1, 2, 1, 3, 2]);
  const geometry = new THREE.InstancedBufferGeometry().copy(base);
  geometry.instanceCount = DROP_COUNT;
  const drops = new Float32Array(DROP_COUNT * 3);
  for (let index = 0; index < DROP_COUNT; index++) {
    const radius = Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    drops.set([Math.cos(angle) * radius, Math.sin(angle) * radius, Math.random()], index * 3);
  }
  geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(drops, 3));
  const uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uWindSlant: { value: new THREE.Vector2() },
    uAmount: { value: 0 },
    uLightLevel: { value: lightLevel },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: RAIN_VERTEX_GLSL, fragmentShader: RAIN_FRAGMENT_GLSL, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  scene.add(mesh);

  function update(time, amount, center, wind) {
    mesh.visible = amount > 0.01;
    uniforms.uTime.value = time;
    uniforms.uAmount.value = amount;
    uniforms.uCenter.value.copy(center);
    uniforms.uWindSlant.value.set(wind.x, wind.z).multiplyScalar(wind.strength);
  }

  return { update, mesh };
}

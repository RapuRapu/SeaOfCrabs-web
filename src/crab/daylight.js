import * as THREE from 'three';
import { TIDE_PERIOD_SECONDS } from './world.js';

export const DAY_SECONDS = TIDE_PERIOD_SECONDS * 2;
export const MOON_CYCLE_DAYS = 8;
const DAY_START_OFFSET_SECONDS = DAY_SECONDS * 0.02;
const LATITUDE = THREE.MathUtils.degToRad(18);
const MINIMUM_LIGHT_ELEVATION = 0.16;
const MOON_LIGHT_STRENGTH = 0.17;
const DAY_ENVIRONMENT = 0.55;
const NIGHT_ENVIRONMENT = 0.06;
const TWILIGHT_ENVIRONMENT = 0.12;
const MOON_ENVIRONMENT = 0.07;

const SUN_DAY = new THREE.Color(1.0, 0.86, 0.66);
const SUN_GOLDEN = new THREE.Color(1.0, 0.5, 0.24);
const MOON = new THREE.Color(0.55, 0.66, 1.0);
const ZENITH_DAY = new THREE.Color(0.24, 0.46, 0.78);
const ZENITH_DUSK = new THREE.Color(0.2, 0.25, 0.5);
const ZENITH_NIGHT = new THREE.Color(0.006, 0.01, 0.026);
const HORIZON_DAY = new THREE.Color(0.74, 0.78, 0.8);
const HORIZON_GOLDEN = new THREE.Color(0.98, 0.58, 0.36);
const HORIZON_NIGHT = new THREE.Color(0.02, 0.028, 0.05);
const HAZE_DAY = new THREE.Color(0.62, 0.72, 0.8);
const HAZE_GOLDEN = new THREE.Color(0.7, 0.52, 0.46);
const HAZE_NIGHT = new THREE.Color(0.012, 0.018, 0.034);
const LIGHT_LEVEL_NIGHT = new THREE.Color(0.06, 0.08, 0.13);

export const dayFraction = (worldTime) => ((((worldTime + DAY_START_OFFSET_SECONDS) / DAY_SECONDS) % 1) + 1) % 1;
export const moonPhase = (worldTime) => ((((worldTime + DAY_START_OFFSET_SECONDS) / (DAY_SECONDS * MOON_CYCLE_DAYS)) % 1) + 1) % 1;
export const dayStartTime = (fraction) => fraction * DAY_SECONDS - DAY_START_OFFSET_SECONDS;

function skyDirection(hourAngle, target) {
  return target.set(-Math.sin(hourAngle), Math.cos(LATITUDE) * Math.cos(hourAngle), Math.sin(LATITUDE) * Math.cos(hourAngle)).normalize();
}

export function clockText(worldTime) {
  const minutes = Math.floor(dayFraction(worldTime) * 24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function createDaylight(lighting, lightLevel) {
  const sunDirection = new THREE.Vector3();
  const moonDirection = new THREE.Vector3();
  const moonGlow = new THREE.Color();
  const moonTint = (strength) => moonGlow.copy(MOON).multiplyScalar(strength);
  const state = { sunElevation: 1, moonLight: 0, daylight: 1, environmentIntensity: DAY_ENVIRONMENT, isNight: false };

  function update(worldTime) {
    const hourAngle = (dayFraction(worldTime) - 0.5) * Math.PI * 2;
    const phase = moonPhase(worldTime);
    skyDirection(hourAngle, sunDirection);
    skyDirection(hourAngle - phase * Math.PI * 2, moonDirection);
    const sunElevation = sunDirection.y;
    const daylight = THREE.MathUtils.smoothstep(sunElevation, -0.06, 0.22);
    const golden = (1 - THREE.MathUtils.smoothstep(sunElevation, 0.04, 0.38)) * THREE.MathUtils.smoothstep(sunElevation, -0.12, 0.02);
    const twilight = THREE.MathUtils.smoothstep(sunElevation, -0.3, -0.02) * (1 - daylight);
    const moonIllumination = (1 - Math.cos(phase * Math.PI * 2)) / 2;
    const moonLight = THREE.MathUtils.smoothstep(moonDirection.y, 0.0, 0.25) * moonIllumination * (1 - daylight);
    const lightFromSun = sunElevation > -0.03 || moonLight < 0.02;
    const light = lightFromSun ? sunDirection : moonDirection;
    lighting.sunDirection.set(light.x, Math.max(light.y, MINIMUM_LIGHT_ELEVATION), light.z).normalize();
    if (lightFromSun) lighting.sunColor.copy(SUN_DAY).lerp(SUN_GOLDEN, golden).multiplyScalar(daylight);
    else lighting.sunColor.copy(MOON).multiplyScalar(MOON_LIGHT_STRENGTH * moonLight);
    const dusk = 1 - daylight;
    lighting.zenithColor.copy(ZENITH_DAY).lerp(ZENITH_DUSK, golden).lerp(ZENITH_NIGHT, dusk).add(moonTint(moonLight * 0.03));
    lighting.horizonColor.copy(HORIZON_DAY).lerp(HORIZON_GOLDEN, golden).lerp(HORIZON_NIGHT, dusk).add(moonTint(moonLight * 0.03));
    lighting.hazeColor.copy(HAZE_DAY).lerp(HAZE_GOLDEN, golden).lerp(HAZE_NIGHT, dusk).add(moonTint(moonLight * 0.025));
    lightLevel.setRGB(1, 1, 1).lerp(LIGHT_LEVEL_NIGHT, dusk).add(moonTint(moonLight * 0.12));
    Object.assign(state, {
      sunElevation,
      moonLight,
      daylight,
      isNight: daylight < 0.05,
      environmentIntensity: DAY_ENVIRONMENT * daylight + NIGHT_ENVIRONMENT * dusk + MOON_ENVIRONMENT * moonLight + TWILIGHT_ENVIRONMENT * twilight,
    });
    return state;
  }

  return { state, update };
}

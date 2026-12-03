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
const NIGHT_DAYLIGHT = 0.05;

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

const sunScratch = new THREE.Vector3();
export const sunElevationAt = (worldTime) => skyDirection((dayFraction(worldTime) - 0.5) * Math.PI * 2, sunScratch).y;
export const daylightAt = (worldTime) => THREE.MathUtils.smoothstep(sunElevationAt(worldTime), -0.06, 0.22);
export const isNightAt = (worldTime) => daylightAt(worldTime) < NIGHT_DAYLIGHT;

export function clockText(worldTime) {
  const minutes = Math.floor(dayFraction(worldTime) * 24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function createDaylight(lighting, lightLevel) {
  const sunDirection = new THREE.Vector3();
  const moonDirection = new THREE.Vector3();
  const moonGlow = new THREE.Color();
  const grey = new THREE.Color();
  const flashTint = new THREE.Color();
  const moonTint = (strength) => moonGlow.copy(MOON).multiplyScalar(strength);
  const state = { sunElevation: 1, moonLight: 0, daylight: 1, environmentIntensity: DAY_ENVIRONMENT, isNight: false };

  function update(worldTime, weather = null, flash = 0) {
    const cloud = weather ? weather.cloud : 0;
    const fogginess = weather ? weather.fog : 0;
    const rain = weather ? weather.rain : 0;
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
    const greyness = cloud * 0.8;
    const overcastBrightness = 1 - cloud * 0.45;
    grey.setRGB(0.55, 0.58, 0.6).multiplyScalar(daylight * overcastBrightness + 0.03);
    lighting.zenithColor.lerp(grey, greyness);
    lighting.horizonColor.lerp(grey, greyness);
    lighting.hazeColor.lerp(grey, Math.max(greyness, fogginess * 0.85));
    lighting.sunColor.multiplyScalar(1 - cloud * 0.93);
    if (flash > 0) {
      lighting.sunColor.add(flashTint.setRGB(1.2, 1.3, 1.6).multiplyScalar(flash));
      lighting.hazeColor.lerp(flashTint.setRGB(0.6, 0.62, 0.7), flash * 0.5);
    }
    lightLevel.setRGB(1, 1, 1).lerp(LIGHT_LEVEL_NIGHT, dusk).add(moonTint(moonLight * 0.12)).multiplyScalar(1 - cloud * 0.35).addScalar(flash * 0.6);
    Object.assign(state, {
      sunElevation,
      moonLight,
      daylight,
      isNight: daylight < NIGHT_DAYLIGHT,
      environmentIntensity: (DAY_ENVIRONMENT * daylight * (1 + cloud * 1.1) * (1 - rain * 0.55) + NIGHT_ENVIRONMENT * dusk + MOON_ENVIRONMENT * moonLight * (1 - cloud) + TWILIGHT_ENVIRONMENT * twilight) + flash * 0.7,
    });
    return state;
  }

  return { state, update };
}

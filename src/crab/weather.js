import * as THREE from 'three';
import { DAY_SECONDS, dayStartTime } from './daylight.js';

export const WEATHER_KINDS = {
  clear: { label: 'Clear', icon: '☀️', cloud: 0.05, rain: 0, fog: 0, wind: 0.12, surge: 0, lightning: 0 },
  partly: { label: 'Partly cloudy', icon: '🌤', cloud: 0.42, rain: 0, fog: 0, wind: 0.25, surge: 0, lightning: 0 },
  overcast: { label: 'Overcast', icon: '☁️', cloud: 0.88, rain: 0, fog: 0.1, wind: 0.35, surge: 0, lightning: 0 },
  rain: { label: 'Rain', icon: '🌧', cloud: 0.95, rain: 0.65, fog: 0.25, wind: 0.4, surge: 0, lightning: 0 },
  fog: { label: 'Fog', icon: '🌫', cloud: 0.6, rain: 0, fog: 1, wind: 0.03, surge: 0, lightning: 0 },
  thunder: { label: 'Thunderstorm', icon: '⛈', cloud: 1, rain: 1, fog: 0.35, wind: 0.6, surge: 0, lightning: 1 },
  gale: { label: 'Gale', icon: '🌬', cloud: 1, rain: 0.8, fog: 0.3, wind: 1, surge: 0.6, lightning: 0.15 },
};
export const FORCEABLE_WEATHER = ['auto', ...Object.keys(WEATHER_KINDS)];

const SLOTS_PER_DAY = 4;
const SLOT_SECONDS = DAY_SECONDS / SLOTS_PER_DAY;
const BLEND_SECONDS = 50;
const EPISODES = [
  { weight: 3, slots: ['clear', 'clear', 'partly', 'clear'] },
  { weight: 2, slots: ['clear', 'partly', 'partly', 'clear'] },
  { weight: 2, slots: ['partly', 'overcast', 'rain', 'partly'] },
  { weight: 1.5, slots: ['clear', 'fog', 'partly', 'clear'] },
  { weight: 1.5, slots: ['clear', 'clear', 'thunder', 'partly'] },
  { weight: 1.5, slots: ['overcast', 'gale', 'gale', 'rain'] },
  { weight: 1, slots: ['overcast', 'rain', 'rain', 'overcast'] },
];
const TOTAL_WEIGHT = EPISODES.reduce((sum, episode) => sum + episode.weight, 0);
const PARAMETERS = ['cloud', 'rain', 'fog', 'wind', 'surge', 'lightning'];

function hash(value) {
  let state = (Math.imul(value | 0, 0x9e3779b1) ^ 0x85ebca6b) >>> 0;
  state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) >>> 0;
  state = Math.imul(state ^ (state >>> 12), 0x297a2d39) >>> 0;
  return ((state ^ (state >>> 15)) >>> 0) / 4294967296;
}

function episodeOf(day) {
  let pick = hash(day * 7 + 3) * TOTAL_WEIGHT;
  for (const episode of EPISODES) {
    pick -= episode.weight;
    if (pick <= 0) return episode;
  }
  return EPISODES[0];
}

const slotTimeOf = (worldTime) => worldTime - dayStartTime(0);
const slotIndexAt = (worldTime) => Math.floor(slotTimeOf(worldTime) / SLOT_SECONDS);

export function kindOfSlot(slotIndex) {
  const day = Math.floor(slotIndex / SLOTS_PER_DAY);
  return episodeOf(day).slots[((slotIndex % SLOTS_PER_DAY) + SLOTS_PER_DAY) % SLOTS_PER_DAY];
}

function windAngleOf(slotIndex, kind) {
  if (kind === 'gale') return Math.PI + (hash(slotIndex * 13 + 1) - 0.5) * 0.8;
  return hash(Math.floor(slotIndex / SLOTS_PER_DAY) * 11 + 5) * Math.PI * 2;
}

export function createWeather() {
  let forced = 'auto';
  const state = { kind: 'clear', nextKind: 'clear', slotIndex: 0, slotProgress: 0, windX: 0, windZ: 1, ...Object.fromEntries(PARAMETERS.map((name) => [name, 0])) };

  function kindAt(slotIndex) {
    return forced === 'auto' ? kindOfSlot(slotIndex) : forced;
  }

  const scratch = { ...state };

  function sample(worldTime, target = state) {
    const slotIndex = slotIndexAt(worldTime);
    const intoSlot = slotTimeOf(worldTime) - slotIndex * SLOT_SECONDS;
    const kind = kindAt(slotIndex);
    const previous = kindAt(slotIndex - 1);
    const blend = THREE.MathUtils.smoothstep(intoSlot, 0, BLEND_SECONDS);
    const now = WEATHER_KINDS[kind];
    const before = WEATHER_KINDS[previous];
    for (const name of PARAMETERS) target[name] = THREE.MathUtils.lerp(before[name], now[name], blend);
    const angle = THREE.MathUtils.lerp(windAngleOf(slotIndex - 1, previous), windAngleOf(slotIndex, kind), blend);
    Object.assign(target, { kind, nextKind: kindAt(slotIndex + 1), slotIndex, slotProgress: intoSlot / SLOT_SECONDS, windX: Math.sin(angle), windZ: Math.cos(angle) });
    return target;
  }

  return {
    state,
    sample,
    surgeAt: (worldTime) => sample(worldTime, scratch).surge,
    force: (kind) => { forced = FORCEABLE_WEATHER.includes(kind) ? kind : 'auto'; },
    forced: () => forced,
  };
}

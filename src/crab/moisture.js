import { SHELLS, QUALITIES } from './gear.js';

export const AIR_SECONDS = 40;
export const NAKED_WATER_SECONDS = 25;
export const WATER_SECONDS_BY_SHELL_SIZE = { 1: 70, 2: 105, 3: 140 };
export const DRIED_OUT_SPEED_FACTOR = 0.65;
export const DROWNING_HEALTH_SHARE_PER_SECOND = 0.06;

const SHADE_DRYING_RATE = 0.55;
const SUN_DRYING_RATE = 0.75;
const WIND_DRYING_SHARE = 0.5;
const SHELTER_DRYING_FACTOR = 0.15;
const WATER_REFILL_PER_SECOND = 30;
const WET_SAND_REFILL_PER_SECOND = 2.5;
const RAIN_REFILL_PER_SECOND = 4;
const AIR_REFILL_PER_SECOND = 15;
const LOW_SHARE = 0.25;
const AIR_WARNING_SECONDS = 10;

export function shellWaterCapacity(shellItem) {
  if (!shellItem) return NAKED_WATER_SECONDS;
  const size = SHELLS[shellItem.kind] ? SHELLS[shellItem.kind].size : 1;
  const qualityFactor = QUALITIES[shellItem.quality || 'fine'].factor;
  return Math.round((WATER_SECONDS_BY_SHELL_SIZE[size] || WATER_SECONDS_BY_SHELL_SIZE[1]) * qualityFactor);
}

export function dryingRate({ sunshine, wind, sheltered, dryingMultiplier = 1 }) {
  const rate = (SHADE_DRYING_RATE + SUN_DRYING_RATE * sunshine) * (1 + WIND_DRYING_SHARE * wind) * dryingMultiplier;
  return sheltered ? rate * SHELTER_DRYING_FACTOR : rate;
}

export function createMoisture(saved = null) {
  const state = { water: saved && Number.isFinite(saved.water) ? saved.water : Infinity, air: saved && Number.isFinite(saved.air) ? saved.air : AIR_SECONDS, waterCapacity: 1, driedOut: false, waterWarned: false, airWarned: false, drowning: false };

  function update(deltaTime, conditions) {
    const events = [];
    state.waterCapacity = conditions.waterCapacity;
    state.water = Math.min(state.water, state.waterCapacity);
    if (conditions.inWater) state.water += WATER_REFILL_PER_SECOND * deltaTime;
    else {
      let gain = 0;
      if (conditions.onWetSand) gain += WET_SAND_REFILL_PER_SECOND;
      if (!conditions.sheltered) gain += RAIN_REFILL_PER_SECOND * conditions.rain;
      state.water += gain > 0 ? gain * deltaTime : -dryingRate(conditions) * deltaTime;
    }
    state.water = Math.max(0, Math.min(state.waterCapacity, state.water));
    const waterShare = state.water / state.waterCapacity;
    if (!state.waterWarned && waterShare < LOW_SHARE && state.water > 0) {
      state.waterWarned = true;
      events.push('waterLow');
    }
    if (!state.driedOut && state.water <= 0) {
      state.driedOut = true;
      events.push('driedOut');
    }
    if (state.driedOut && waterShare >= LOW_SHARE) {
      state.driedOut = false;
      events.push('waterRestored');
    }
    if (waterShare >= 0.5) state.waterWarned = false;

    if (conditions.headUnderwater) state.air = Math.max(0, state.air - deltaTime);
    else state.air = Math.min(AIR_SECONDS, state.air + AIR_REFILL_PER_SECOND * deltaTime);
    if (!state.airWarned && conditions.headUnderwater && state.air <= AIR_WARNING_SECONDS && state.air > 0) {
      state.airWarned = true;
      events.push('airLow');
    }
    if (state.air > AIR_WARNING_SECONDS) state.airWarned = false;
    const drowning = conditions.headUnderwater && state.air <= 0;
    if (drowning && !state.drowning) events.push('drowning');
    state.drowning = drowning;
    return events;
  }

  function refill() {
    state.water = state.waterCapacity;
    state.air = AIR_SECONDS;
    Object.assign(state, { driedOut: false, waterWarned: false, airWarned: false, drowning: false });
  }

  return {
    state,
    update,
    refill,
    speedFactor: () => (state.driedOut ? DRIED_OUT_SPEED_FACTOR : 1),
    serialize: () => ({ water: Math.round(state.water * 10) / 10, air: Math.round(state.air * 10) / 10 }),
  };
}

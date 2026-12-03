import os, json
from playwright.sync_api import sync_playwright

URL = 'file://' + os.path.abspath('dist/index.html') + '?quality=low&dpr=0.5&norender' + os.environ.get('CRAB_QUERY', '')

HELPERS = r'''() => {
window.__step = (seconds, until) => { const d = window.__debug; let t = 0; for (; t < seconds; t += 1/60) { d.simulate(1/60); if (until && until()) break; } return t; };
window.__place = (x, z) => { const d = window.__debug; Object.assign(d.player, { x, z, path: [], pathIndex: 0, speed: 0 }); d.simulate(1/60); };
window.__dayTime = (fraction, days = 1) => (fraction + days) * 960 - 19.2;
window.__findSpot = (test) => { const d = window.__debug; for (let z = -120; z < 140; z += 2) for (let x = -200; x < 200; x += 2) { if (!d.navigation.nearestWalkable) continue; if (test(x, z)) return { x, z }; } return null; };
}'''

FLOW = r'''
() => {
  const d = window.__debug;
  const out = {};
  const m = d.moisture;
  d.setPaused(false);
  d.weather.force('clear');
  out.capacities = { naked: null, snail: null };
  d.save.worldTime = window.__dayTime(0.5);
  d.goHome();
  window.__step(0.2);
  out.capacities.snail = m.state.waterCapacity;
  out.startsFull = m.state.water >= m.state.waterCapacity - 1;
  out.meterHiddenWhenFull = document.querySelector('#hud .moisture-meter.water').classList.contains('hidden');

  const yard = d.home.yard;
  const open = { x: yard.x + 6, z: yard.z - 4 };
  window.__place(open.x, open.z);
  out.openSpotSheltered = d.isSheltered();
  const before = m.state.water;
  window.__step(10);
  out.middayDrainPerSecond = (before - m.state.water) / 10;
  d.renderScene();
  out.meterShownWhenDraining = !document.querySelector('#hud .moisture-meter.water').classList.contains('hidden');

  d.save.worldTime = window.__dayTime(0.0, 2);
  m.refill();
  window.__step(10);
  out.nightDrainPerSecond = (m.state.waterCapacity - m.state.water) / 10;

  d.save.worldTime = window.__dayTime(0.5, 3);
  m.refill();
  window.__place(d.home.shelterSpot.x, d.home.shelterSpot.z);
  out.shelterSpotSheltered = d.isSheltered();
  window.__step(10);
  out.shelterDrainPerSecond = (m.state.waterCapacity - m.state.water) / 10;

  window.__place(open.x, open.z);
  const logBefore = d.hud.gameLog ? d.hud.gameLog.lines ? d.hud.gameLog.lines.length : 0 : 0;
  const speedBefore = d.playerStats().speedFactor;
  window.__step(120, () => m.state.driedOut);
  out.driedOut = m.state.driedOut;
  out.speedFactorWhenDry = m.speedFactor();
  d.renderScene();
  out.buffMentionsDry = (document.querySelector('#hud .buff-chip') || {}).textContent || '';
  out.logText = document.querySelector('#hud').textContent.includes('drying out');

  d.weather.force('rain');
  window.__step(70);
  out.rainRefillsFromEmpty = m.state.water;
  out.rainEndsDriedOut = !m.state.driedOut;
  d.weather.force('clear');

  const sea = window.__findSpot((x, z) => { const depth = d.world.waterLevelAt(x, z, d.tideState.seaLevel) - d.world.heightAt(x, z); return depth > 0.3 && depth < 1.2 && d.navigation.nearestWalkable(x, z, 0.5); });
  m.state.water = 0; m.state.driedOut = true;
  window.__place(sea.x, sea.z);
  window.__step(4);
  out.seaRefillsQuickly = m.state.water >= m.state.waterCapacity - 0.01;
  out.seaRestoresSpeed = m.speedFactor() === 1;

  d.save.worldTime = 120;
  window.__step(0.1);
  const deep = window.__findSpot((x, z) => { const depth = d.world.waterLevelAt(x, z, d.tideState.seaLevel) - d.world.heightAt(x, z); return depth > 2.6 && d.navigation.nearestWalkable(x, z, 0.5); });
  out.deepSpot = deep;
  window.__place(deep.x, deep.z);
  out.depthAtDeep = d.player.waterDepth;
  window.__step(20);
  out.airAfter20 = m.state.air;
  const healthBefore = d.progression.state.health;
  window.__step(25);
  out.drowning = m.state.drowning;
  out.healthLostDrowning = healthBefore - d.progression.state.health;
  d.renderScene();
  out.airMeterAlarm = document.querySelector('#hud .moisture-meter.air').classList.contains('alarm');
  window.__place(sea.x, sea.z);
  window.__step(3);
  out.airRefilled = m.state.air;
  out.notDrowningAfterSurfacing = !m.state.drowning;

  window.__place(deep.x, deep.z);
  window.__step(80, () => d.player.dyingTimer > 0 || !d.player.alive);
  window.__step(6);
  out.drownedAndRespawned = d.progression.state.health === d.progression.maxHealth();
  out.respawnFull = m.state.air === 40 && m.state.water >= m.state.waterCapacity - 6;

  d.persist();
  const stored = JSON.parse(localStorage.getItem('seaofcrabs-crab-save'));
  out.savedMoisture = stored.moisture;

  const gull = d.enemies.list.find((enemy) => enemy.kind === 'gull');
  d.save.worldTime = window.__dayTime(0.02, 5);
  d.goHome();
  window.__step(25);
  out.gullAsleepAtNight = Boolean(gull.asleep);
  out.gullAltitudeAtNight = gull.altitude;
  d.save.worldTime = window.__dayTime(0.4, 6);
  window.__step(8);
  out.gullAwakeByDay = !gull.asleep && gull.altitude > 5;
  return out;
}
'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 900, 'height': 600})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    page.wait_for_function('window.__debug', timeout=60000)
    page.evaluate('() => window.__debug.startOver()')
    page.wait_for_function('window.__debug', timeout=60000)
    page.evaluate(HELPERS)
    out = page.evaluate(FLOW)
    out['errors'] = errors
    print(json.dumps(out, indent=1))
    checks = {
        'snail capacity 70': out['capacities']['snail'] == 70,
        'starts full, meter hidden': out['startsFull'] and out['meterHiddenWhenFull'],
        'drains in midday sun': 0.9 < out['middayDrainPerSecond'] < 2.2 and not out['openSpotSheltered'],
        'meter shows while draining': out['meterShownWhenDraining'],
        'night drains slower': out['nightDrainPerSecond'] < out['middayDrainPerSecond'] * 0.6,
        'shelter drains much slower': out['shelterSpotSheltered'] and out['shelterDrainPerSecond'] < out['middayDrainPerSecond'] * 0.25,
        'dries out and slows': out['driedOut'] and abs(out['speedFactorWhenDry'] - 0.65) < 1e-6 and 'Dried out' in out['buffMentionsDry'],
        'rain refills': out['rainRefillsFromEmpty'] > 50 and out['rainEndsDriedOut'],
        'sea refills fast and restores speed': out['seaRefillsQuickly'] and out['seaRestoresSpeed'],
        'air drains underwater': 19 < out['airAfter20'] < 21,
        'drowning costs health': out['drowning'] and out['healthLostDrowning'] > 0 and out['airMeterAlarm'],
        'surfacing refills air': out['airRefilled'] >= 40 - 0.01 and out['notDrowningAfterSurfacing'],
        'drowning death respawns full': out['drownedAndRespawned'] and out['respawnFull'],
        'moisture saved': isinstance(out['savedMoisture'], dict) and 'air' in out['savedMoisture'],
        'gull sleeps at night': out['gullAsleepAtNight'] and out['gullAltitudeAtNight'] < 0.05,
        'gull wakes by day': out['gullAwakeByDay'],
        'no page errors': not errors,
    }
    failed = [name for name, ok in checks.items() if not ok]
    for name, ok in checks.items():
        print(('PASS ' if ok else 'FAIL ') + name)
    browser.close()
    if failed:
        raise SystemExit(1)

import os, json, base64
from playwright.sync_api import sync_playwright

URL = 'file://' + os.path.abspath('dist/index.html') + '?quality=low&dpr=0.5&norender' + os.environ.get('CRAB_QUERY', '')

FLOW = r'''
() => {
  const d = window.__debug;
  const out = {};
  const step = (seconds, until) => { let t = 0; for (; t < seconds; t += 1 / 60) { d.simulate(1 / 60); if (until && until()) break; } return t; };
  const place = (x, z) => { Object.assign(d.player, { x, z, path: [], pathIndex: 0 }); d.simulate(1 / 60); };
  const dayTime = (fraction, days) => (fraction + days) * 960 - 19.2;
  const walk = (to, limit) => { d.setDestination(to.x, to.z); let t = 0, driedAt = null; for (; t < limit; t += 1 / 60) { d.simulate(1 / 60); if (d.moisture.state.driedOut && driedAt === null) driedAt = t; if (Math.hypot(d.player.x - to.x, d.player.z - to.z) < 3) break; if (!d.player.path.length && t > 1) d.setDestination(to.x, to.z); } return { seconds: t, driedAt, water: d.moisture.state.water }; };
  d.setPaused(false);
  d.weather.force('clear');
  const calm = () => d.enemies.calmAll(100000, d.simulationTime());
  calm();

  d.save.inventory.kelp = 6; d.save.inventory.cord = 2;
  out.recipeShown = d.isRecipeDiscovered('gadget', 'kelpWrap', { cost: { kelp: 6, cord: 2 } });
  const wrap = d.gear.craft('gadget', 'kelpWrap', d.save.inventory);
  out.crafted = Boolean(wrap) && d.save.inventory.kelp === 0 && d.save.inventory.cord === 0;
  d.save.worldTime = dayTime(0.5, 1);
  d.goHome(); step(0.2);
  const capacityBefore = d.moisture.state.waterCapacity;
  d.backpack.open();
  out.gadgetSlotRendered = Boolean(document.querySelector('#hud .equip-slot[data-slot="gadget"]'));
  d.wearItem(wrap.id);
  step(0.2);
  out.capacity = [capacityBefore, d.moisture.state.waterCapacity];
  out.wornShown = (document.querySelector('#hud .equip-slot[data-slot="gadget"] .equip-name') || {}).textContent;
  d.backpack.close();
  out.wrapVisible = d.hermit.root.getObjectByName('kelpWrap').visible;

  const yard = d.home.yard;
  const measure = (x, z) => { place(x, z); d.moisture.refill(); const before = d.moisture.state.water; step(5); return (before - d.moisture.state.water) / 5; };
  const yardRateWrapped = measure(yard.x + 6, yard.z - 4);
  const duneRateWrapped = measure(-420, -200);
  d.unequipItem('gadget');
  const yardRate = measure(yard.x + 6, yard.z - 4);
  const duneRate = measure(-420, -200);
  out.rates = { yardRate, duneRate, yardRateWrapped, duneRateWrapped };
  d.save.worldTime = dayTime(0.0, 2);
  const duneNightRate = measure(-420, -200);
  out.duneNightRate = duneNightRate;
  out.duneHint = document.querySelector('#hud').textContent.includes('Kelp wrap');

  d.save.worldTime = dayTime(0.5, 3);
  d.goHome(); step(0.1); d.moisture.refill(); d.moisture.state.driedOut = false;
  out.noWrapToWaystation = walk({ x: -243.5, z: -168 }, 200);
  d.wearItem(wrap.id);
  d.save.worldTime = dayTime(0.5, 4);
  d.goHome(); step(0.1); d.moisture.refill(); d.moisture.state.driedOut = false;
  out.wrapToWaystation = walk({ x: -243.5, z: -168 }, 200);
  out.aliveAfterTrips = d.player.alive;
  const waystationShelter = { x: -247.8, z: -170.6 };
  walk(waystationShelter, 10);
  out.wakeAt = d.save.wakeAt;

  const pond = d.world.pools.find((pool) => pool.dunePond);
  d.moisture.state.water = 5;
  place(pond.x, pond.z);
  step(5);
  out.pondRefills = d.moisture.state.water >= d.moisture.state.waterCapacity - 0.5;
  out.pondDepth = d.world.retained.levelAt(pond.x, pond.z) - d.world.heightAt(pond.x, pond.z);

  const cask = d.world.campProps.find((prop) => prop.kind === 'barrel');
  out.caskAt = [Math.round(cask.x), Math.round(cask.z)];
  d.moisture.state.water = 3;
  const caskSpot = d.navigation.nearestWalkable(cask.x + cask.radius + 1.5, cask.z, 3);
  place(caskSpot.x, caskSpot.z);
  step(5);
  out.caskRefills = d.moisture.state.water >= d.moisture.state.waterCapacity - 0.5;
  out.campDistanceFromHome = Math.round(Math.hypot(d.world.campProps[0].x - 20, d.world.campProps[0].z + 30));

  out.ghostCrabs = d.enemies.list.filter((enemy) => enemy.kind === 'ghostCrab').map((enemy) => [Math.round(enemy.home.x), Math.round(enemy.home.z)]);
  out.fulgurite = d.resources.nodes.filter((node) => node.type === 'fulgurite' && !node.gathered).map((node) => [Math.round(node.x), Math.round(node.z)]);

  place(-300, -150);
  d.die();
  step(6);
  out.respawnNearWaystation = Math.hypot(d.player.x - -243.5, d.player.z - -168) < 6;
  out.gadgetDropped = d.gear.state.gadgets.length === 0 && d.remains.list.some((entry) => (entry.gear.gadgets || []).length === 1);
  const remainsEntry = d.remains.list.find((entry) => (entry.gear.gadgets || []).length);
  d.recoverRemains(remainsEntry);
  out.gadgetRecoveredAndWorn = d.gear.wornGadget() && d.gear.wornGadget().kind === 'kelpWrap';

  d.persist();
  const stored = JSON.parse(localStorage.getItem('seaofcrabs-crab-save'));
  out.saved = { version: stored.version, wakeAt: stored.wakeAt, gadgets: stored.gear.gadgets.length, worn: stored.gear.wornGadgetId };
  return out;
}
'''

OLD_SAVE_CHECK = r'''
() => {
  const d = window.__debug;
  return { x: Math.round(d.player.x), z: Math.round(d.player.z), remains: d.remains.list.map((entry) => [Math.round(entry.x), Math.round(entry.z)]), version: d.save.version, fogLength: d.fog.serialize().length };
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
    out = page.evaluate(FLOW)
    fresh_fog_length = page.evaluate('() => window.__debug.fog.serialize().length')
    stored = page.evaluate("() => JSON.parse(localStorage.getItem('seaofcrabs-crab-save'))")
    old_columns_share = 768 / 1152
    old_fog = base64.b64encode(bytes(int(len(base64.b64decode(stored['fog'])) * old_columns_share))).decode()
    stored.update({'version': 8, 'x': -250, 'z': -160, 'fog': old_fog, 'remains': [{'x': -262, 'z': -172, 'inventory': {'scrap': 2}, 'gear': {'shells': [], 'claws': [], 'wornShellId': None, 'wornClawsId': None}}]})
    context = browser.new_context()
    context.add_init_script('localStorage.setItem("seaofcrabs-crab-save", ' + json.dumps(json.dumps(stored)) + ')')
    old_page = context.new_page()
    old_page.on('pageerror', lambda error: errors.append(str(error)))
    old_page.goto(URL)
    old_page.wait_for_function('window.__debug', timeout=60000)
    out['migrated'] = old_page.evaluate(OLD_SAVE_CHECK)
    out['freshFogLength'] = fresh_fog_length
    out['errors'] = errors
    print(json.dumps(out, indent=1))
    rates = out['rates']
    checks = {
        'recipe shown once kelp and cord are known': out['recipeShown'],
        'kelp wrap crafted from 6 kelp + 2 cord': out['crafted'],
        'backpack has a gadget slot showing the wrap': out['gadgetSlotRendered'] and out['wornShown'] == 'Kelp wrap',
        'wrap raises shell water 70 -> 126': out['capacity'] == [70, 126],
        'wrap is visible on the shell': out['wrapVisible'],
        'dunes dry 1.5x faster at midday': abs(rates['duneRate'] / rates['yardRate'] - 1.5) < 0.08,
        'wrap dries 25% slower': abs(rates['yardRateWrapped'] / rates['yardRate'] - 0.75) < 0.05,
        'dune heat fades at night': out['duneNightRate'] < rates['yardRate'] * 0.6,
        'no wrap: dried out before the waystation at midday': out['noWrapToWaystation']['driedAt'] is not None,
        'wrap: reaches the waystation wet at midday': out['wrapToWaystation']['driedAt'] is None and out['wrapToWaystation']['water'] > 40,
        'waystation becomes the wake point': out['wakeAt'] == 'waystation',
        'dune pond holds water and refills': out['pondRefills'] and out['pondDepth'] > 0.5,
        'camp water cask refills': out['caskRefills'],
        'camp is far (>500 units)': out['campDistanceFromHome'] > 500,
        'ghost crabs live in the west dunes': len(out['ghostCrabs']) >= 6 and all(x < -300 and z < -100 for x, z in out['ghostCrabs']),
        'fulgurite lies in the far dunes': len(out['fulgurite']) == 3 and all(x < -300 and z < -110 for x, z in out['fulgurite']),
        'death: wakes at the waystation': out['respawnNearWaystation'],
        'death: gadget stays on the remains': out['gadgetDropped'],
        'remains give the gadget back worn': bool(out['gadgetRecoveredAndWorn']),
        'save v9 keeps gadget and wake point': out['saved']['version'] == 9 and out['saved']['wakeAt'] == 'waystation' and out['saved']['gadgets'] == 1,
        'v8 save: crab and remains in old camp move to the new camp': out['migrated']['x'] < -480 and all(x < -480 for x, z in out['migrated']['remains']),
        'v8 save: fog grows to the wider map': out['migrated']['fogLength'] == out['freshFogLength'],
        'no page errors': not errors,
    }
    failed = [name for name, ok in checks.items() if not ok]
    for name, ok in checks.items():
        print(('PASS ' if ok else 'FAIL ') + name)
    browser.close()
    if failed:
        raise SystemExit(1)

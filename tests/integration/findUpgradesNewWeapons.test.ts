/**
 * PoE2 1.0's swords and axes rank with their own affixes: PoB 0.26's trade mod data (Data/QueryMods.lua) holds rows for
 * 1HSword, 1HAxe, 2HSword and 2HAxe (PoB 0.25 held none, and the bridge then borrowed the maces' rows).
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';

const ENGINE_TIMEOUT = 240_000;

engineDescribe("find_upgrades on 1.0's swords and axes", () => {
  let f: SessionFixture;
  beforeAll(async () => {
    f = await startSessionFixture();
    const load = await f.call('lua_new_build', {});
    if (load.isError) throw new Error(load.text);
  }, ENGINE_TIMEOUT);
  afterAll(async () => f?.close(), 60_000);

  it.each([
    ['Shortsword', 'Weapon 1', 'weapon.onesword'],
    ['Dull Hatchet', 'Weapon 1', 'weapon.oneaxe'],
    ['Regalia Longsword', 'Weapon 1', 'weapon.twosword'],
  ])(
    'a %s in %s is ranked with its own affixes, and the link searches %s',
    async (base, slot, category) => {
      expect((await f.call('add_item', { item_text: `Rarity: Normal\n${base}`, slot_name: slot })).isError).toBe(false);
      const out = await f.call('find_upgrades', { slot, link_only: true, league: 'Standard' });
      expect(out.isError).toBe(false);
      expect(out.text).toMatch(/^Ranking \(.*Physical Damage \d/m);
      expect(out.text).not.toContain('none: PoB found no affix that gains');
      expect(out.text).not.toContain('PoB has no affix data');
      const q = /[?&]q=([^\s&]+)/.exec(out.text)?.[1];
      expect(q).toBeDefined();
      expect(decodeURIComponent(q!)).toContain(`"${category}"`);
    },
    ENGINE_TIMEOUT,
  );
});

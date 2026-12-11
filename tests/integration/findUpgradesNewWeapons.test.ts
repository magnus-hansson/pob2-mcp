/**
 * PoB 0.25's trade mod data (Data/QueryMods.lua) has no rows for PoE2 1.0's swords and axes, so PoB's query generator
 * found no mod to test on them ("PoB found no mods to search for in Weapon 1"). The bridge ranks such a weapon with the
 * martial weapon of the same hands' mods (Trade.lua MOD_CATEGORY_FALLBACK); the search keeps the item's own category.
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';

const ENGINE_TIMEOUT = 240_000;

engineDescribe("find_upgrades on 1.0's new weapon types (PoB 0.25 has no affix data for them)", () => {
  let f: SessionFixture;
  beforeAll(async () => {
    f = await startSessionFixture();
    const load = await f.call('lua_new_build', {});
    if (load.isError) throw new Error(load.text);
  }, ENGINE_TIMEOUT);
  afterAll(async () => f?.close(), 60_000);

  it.each([
    ['Shortsword', '1HSword', '1HMace', 'weapon.onesword'],
    ['Dull Hatchet', '1HAxe', '1HMace', 'weapon.oneaxe'],
  ])(
    'a %s in Weapon 1 is ranked with %s → %s affixes, and the link searches %s',
    async (base, own, used, category) => {
      expect((await f.call('add_item', { item_text: `Rarity: Normal\n${base}`, slot_name: 'Weapon 1' })).isError).toBe(false);
      const out = await f.call('find_upgrades', { slot: 'Weapon 1', link_only: true, league: 'Standard' });
      expect(out.isError).toBe(false);
      expect(out.text).toMatch(/^Ranking \(.*Adds # to # Physical Damage \d/m);
      expect(out.text).not.toContain('none: PoB found no affix that gains');
      expect(out.text).toContain(`PoB has no affix data for ${own} yet, so the slot's affixes were ranked with ${used}'s`);
      const q = /[?&]q=([^\s&]+)/.exec(out.text)?.[1];
      expect(q).toBeDefined();
      expect(decodeURIComponent(q!)).toContain(`"${category}"`);
    },
    ENGINE_TIMEOUT,
  );

  it('a mace, which has affix data of its own, gets no note', async () => {
    expect((await f.call('add_item', { item_text: 'Rarity: Normal\nWooden Club', slot_name: 'Weapon 1' })).isError).toBe(false);
    const out = await f.call('find_upgrades', { slot: 'Weapon 1', link_only: true, league: 'Standard' });
    expect(out.isError).toBe(false);
    expect(out.text).not.toContain('PoB has no affix data');
  }, ENGINE_TIMEOUT);
});

/**
 * PG-119 (engine, Lua-direct): trade queries for shields and quarterstaves (PoB issue 3102).
 *
 * PoB 0.28 gave shields and quarterstaves base types of their own, and its trade query generator's category names didn't
 * follow, so the shipped `Data/QueryMods.lua` holds only runes for shields and few mods for quarterstaves.
 * `pob-api/API/Patches.lua`'s PG-119 entry adds the missing entries (`API/ShieldMods.lua`) and a targe's trade category.
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const REPO = path.resolve(__dirname, '..', '..');
const GOLDEN = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'builds', 'grenadator.xml'), 'utf8');
const ENGINE_TIMEOUT = 180_000;
const CATEGORIES = ['Targe', 'TowerShield', 'CrestShield', 'Buckler', 'Shield', 'Quarterstaff'];

const item = (base: string) => `Rarity: RARE\nTest Thing\n${base}\nItem Level: 80\nImplicits: 0\n+50 to maximum Life`;

/** The explicit mods PoB's generator, made afresh, holds per category. */
const COUNTS = `
  local gen = new('TradeQueryGenerator'):TradeQueryGenerator({ itemsTab = build.itemsTab })
  local out = {}
  for _, category in ipairs({ ${CATEGORIES.map((c) => `'${c}'`).join(', ')} }) do
    out[category] = 0
    for _, entry in pairs(gen.modData.Explicit) do
      if entry[category] then out[category] = out[category] + 1 end
    end
  end
  return out`;

engineDescribe('PG-119: trade queries for shields and quarterstaves', () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  beforeAll(async () => {
    engine = await startLuaLineClient();
    expect((await engine.request('load_build_xml', { xml: GOLDEN, name: 'Golden' }, { timeoutMs: 120_000 })).ok).toBe(true);
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it('with the patch, each category has its explicit mods: 54 for shields and 56 for quarterstaves, as in PoB 0.27', async () => {
    expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-119');
    expect(await evalLua<Record<string, number>>(COUNTS)).toEqual({
      Targe: 44, TowerShield: 40, CrestShield: 45, Buckler: 35, Shield: 54, Quarterstaff: 56,
    });
  }, ENGINE_TIMEOUT);

  it.each([
    ['Splintered Tower Shield', 'Weapon 2', 'armour.towershield'],
    ['Blazon Crest Shield', 'Weapon 2', 'armour.crestshield'],
    ['Hardwood Targe', 'Weapon 2', 'armour.targe'],
    ['Leather Buckler', 'Weapon 2', 'armour.buckler'],
    ['Wrapped Quarterstaff', 'Weapon 1', 'weapon.warstaff'],
  ])('with the patch, a query for a %s finds mods and searches its own trade category', async (base, slot, category) => {
    await engine.request('load_build_xml', { xml: GOLDEN, name: base }, { timeoutMs: 120_000 });
    if (slot === 'Weapon 2') await engine.request('add_item_text', { text: item('Wooden Club'), slotName: 'Weapon 1' });
    expect((await engine.request('add_item_text', { text: item(base), slotName: slot })).ok).toBe(true);
    const reply = await engine.request('trade_generate_query', { slot }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    const result = reply.result as { itemCategory: string; rankedWeights: unknown[] };
    expect(result.itemCategory).toBe(category);
    expect(result.rankedWeights.length).toBeGreaterThan(0);
  }, ENGINE_TIMEOUT);

  describe('with the patch reverted', () => {
    let pobOwn: Record<string, number> | undefined;

    it("reverts PG-119, reads PoB's own data, and applies the patch again", async () => {
      try {
        expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-119')`)).toBe(true);
        pobOwn = await evalLua<Record<string, number>>(COUNTS);
      } finally {
        await evalLua(`require('API.Patches').apply('PG-119') return true`);
      }
      expect((await evalLua<Record<string, number>>(COUNTS)).Shield).toBe(54);
    }, ENGINE_TIMEOUT);

    it(
      "with the patch reverted, PoB's own data has no explicit mods for a shield (if this fails, PoB regenerated QueryMods.lua: remove PG-119's entry from pob-api/API/Patches.lua and API/ShieldMods.lua)",
      () => {
        if (pobOwn === undefined) return;
        expect(pobOwn.Shield).toBe(0);
      },
    );
  });
});

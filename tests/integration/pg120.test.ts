/**
 * PG-120 (engine, Lua-direct): comparing a sceptre keeps the off-hand item (PoB issue 3101).
 *
 * PoB's calculation setup unequips the off hand when the main-hand replacement isn't marked one-handed in
 * `data.weaponTypeInfo`, and the table has no "Sceptre". `pob-api/API/Patches.lua`'s PG-120 entry adds it.
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const REPO = path.resolve(__dirname, '..', '..');
const GOLDEN = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'builds', 'grenadator.xml'), 'utf8');
const ENGINE_TIMEOUT = 180_000;

const SCEPTRE = 'Rarity: RARE\nTest Thing\nRattling Sceptre\nItem Level: 80\nImplicits: 0\n+50 to maximum Life';
const STAFF = 'Rarity: RARE\nTest Thing\nAshen Staff\nItem Level: 80\nImplicits: 0\n+50 to maximum Life';
const SHIELD = 'Rarity: RARE\nTest Wall\nSplintered Tower Shield\nItem Level: 80\nImplicits: 0\n+100 to maximum Life\n+40% to Fire Resistance';

interface Swap { base: { life: number; block: number }; swap: { life: number; block: number } }

/** PoB's figures as equipped, and with `text` compared in Weapon 1. */
const COMPARE = (text: string) => `
  require('API.BuildOps').get_main_output()
  local calc, base = build.calcsTab:GetMiscCalculator()
  local o = calc({ repSlotName = 'Weapon 1', repItem = new('Item'):Item([[${text}]]) })
  return { base = { life = base.Life, block = base.EffectiveBlockChance }, swap = { life = o.Life, block = o.EffectiveBlockChance } }`;

engineDescribe('PG-120: comparing a sceptre keeps the off-hand item', () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  beforeAll(async () => {
    engine = await startLuaLineClient();
    for (const [action, params] of [
      ['load_build_xml', { xml: GOLDEN, name: 'Golden' }],
      ['add_item_text', { text: SCEPTRE, slotName: 'Weapon 1' }],
      ['add_item_text', { text: SHIELD, slotName: 'Weapon 2' }],
    ] as const) {
      expect((await engine.request(action, params, { timeoutMs: 120_000 })).ok).toBe(true);
    }
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it('with the patch, the same sceptre compared in Weapon 1 changes nothing, and a two-hand staff still drops the shield', async () => {
    expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-120');
    const sceptre = await evalLua<Swap>(COMPARE(SCEPTRE));
    expect(sceptre.base.block).toBeGreaterThan(0);
    expect(sceptre.swap).toEqual(sceptre.base);
    const staff = await evalLua<Swap>(COMPARE(STAFF));
    expect(staff.swap.block).toBe(0);
    expect(staff.swap.life).toBeLessThan(staff.base.life);
  }, ENGINE_TIMEOUT);

  describe('with the patch reverted', () => {
    let pobOwn: Swap | undefined;

    it("reverts PG-120, compares with PoB's own table, and applies the patch again", async () => {
      try {
        expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-120')`)).toBe(true);
        pobOwn = await evalLua<Swap>(COMPARE(SCEPTRE));
      } finally {
        await evalLua(`require('API.Patches').apply('PG-120') return true`);
      }
      const again = await evalLua<Swap>(COMPARE(SCEPTRE));
      expect(again.swap).toEqual(again.base);
    }, ENGINE_TIMEOUT);

    it(
      "with the patch reverted, comparing a sceptre drops the off-hand shield (if this fails, PoB knows a sceptre is one-handed: remove PG-120's entry from pob-api/API/Patches.lua)",
      () => {
        if (pobOwn === undefined) return;
        expect(pobOwn.swap.block).toBe(0);
      },
    );
  });
});

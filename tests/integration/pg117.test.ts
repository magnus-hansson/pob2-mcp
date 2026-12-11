/**
 * PG-117 (engine, Lua-direct): a load after a load that raised.
 *
 * PoB 0.25's build-planner export section (`Classes/ImportTab.lua` RefreshBuildPlannerSets) selects the first entry of
 * its tree, skill and item set lists even when a list is empty, and its select function indexes the nil entry. A build
 * whose load raised (an invalid class id: PassiveSpec raises before a spec is listed) keeps an empty spec list, and the
 * next frame, which is the next load's, raises there: every later load fails until the engine restarts.
 * `pob-api/API/Patches.lua`'s PG-117 entry leaves the lists alone while one is empty.
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const REPO = path.resolve(__dirname, '..', '..');
const GOLDEN = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'builds', 'grenadator.xml'), 'utf8');
/** A valid root whose load raises inside PoB: no class 999 (as `protocol.lua.test.ts`'s). */
const RAISING_XML =
  '<?xml version="1.0" encoding="UTF-8"?><PathOfBuilding2><Build level="1" targetVersion="0_1"/>' +
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classId="999" ascendClassId="0" nodes=""/></Tree></PathOfBuilding2>';
const ENGINE_TIMEOUT = 180_000;

engineDescribe('PG-117: a load after a load that raised', () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  /** The good load's reply after a load that raised. */
  const afterRaise = async (name: string): Promise<{ ok: boolean; error?: string }> => {
    const raised = await engine.request('load_build_xml', { xml: RAISING_XML, name: `${name}-raise` });
    expect(raised.ok).toBe(false);
    const reply = await engine.request('load_build_xml', { xml: GOLDEN, name }, { timeoutMs: 120_000 });
    return { ok: reply.ok === true, error: reply.error as string | undefined };
  };

  beforeAll(async () => {
    engine = await startLuaLineClient();
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it('with the patch, a valid load after a load that raised succeeds, and so does the one after it', async () => {
    expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-117');
    expect(await afterRaise('AfterRaise')).toEqual({ ok: true, error: undefined });
    const again = await engine.request('load_build_xml', { xml: GOLDEN, name: 'Again' });
    expect(again.ok).toBe(true);
  }, ENGINE_TIMEOUT);

  describe('with the wrap reverted', () => {
    let pobOwn: { ok: boolean; error?: string } | undefined;

    it('reverts PG-117, loads after a raise with PoB\'s own method, and applies the patch again', async () => {
      try {
        expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-117')`)).toBe(true);
        pobOwn = await afterRaise('Unpatched');
      } finally {
        await evalLua(`require('API.Patches').apply('PG-117') return true`);
      }
      expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-117');
      // The engine is usable again once the patch is back.
      expect(await afterRaise('Repatched')).toEqual({ ok: true, error: undefined });
    }, ENGINE_TIMEOUT);

    it(
      "with the wrap reverted, a valid load after a load that raised fails in ImportTab (if this fails, PoB guards its build-planner lists: remove PG-117's entry from pob-api/API/Patches.lua)",
      () => {
        // Unset only when the case before failed, which carries the setup error (D-509): this case asserts the bug alone.
        if (pobOwn === undefined) return;
        expect(pobOwn.ok).toBe(false);
        expect(pobOwn.error).toContain('ImportTab.lua');
      },
    );
  });
});

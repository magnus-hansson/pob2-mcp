/**
 * M-19 (D-398): a load names the supports PoB drops from a granted skill's socket group. In process and
 * engine-required.
 *
 * PoB v0.23.1 wiped a granted skill's group (a passive's or an item's) back to its granted gem on every calculation.
 * PoB 0.25 keeps it: a group matched to its grant keeps the gems after the granted one, and a group whose gem level
 * differs from the grant is matched at the grant's level too (`Modules/CalcSetup.lua:1945-1985`), so a file that keeps
 * supports in such a group calculates with them, and a load says nothing. A group nothing grants (its passive isn't
 * allocated) is still removed with its supports: every tool path that loads or imports a build file (a file load, a
 * reload, an import from a code, the session's reload of a file changed on disk, a temporary load of a file) then
 * carries one warning line for it, naming the dropped gems, the group and the passive, and not the granted skill; a
 * temporary load's line names the file too, so compare_builds' two files tell apart.
 *
 * The fixture `granted-supports.xml` is written from the game data: a Mercenary with the Gemling Legionnaire
 * passive Essence of Virtue (node 11641, "Grants Skill: Virtuous Barrier", through node 34882), whose granted
 * group holds Virtuous Barrier with Precision I and Clarity I; a Stoic Sceptre ("Grants Skill: Level 10
 * Discipline") in Weapon 1, whose granted group holds Discipline with Precision II and Clarity II; and a socketed
 * Flash Grenade group with Heft that PoB keeps. The golden build's granted group holds no support. The
 * independent check is PoB's own state (`__test_eval`): each granted group holds only its granted skill.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { GOLDEN_XML, startSessionFixture, writeBuild, type SessionFixture } from '../helpers/engineSession';
import { encodePobCode } from '../../src/utils/buildCode';

const ENGINE_TIMEOUT = 240_000;
const FIXTURE = fs.readFileSync(path.resolve(__dirname, '..', 'fixtures', 'builds', 'granted-supports.xml'), 'utf8');
/** The fixture with the passive's granted gem at level 20 against the grant's 1: PoB's unmatched-group path. */
const FIXTURE_LEVEL_20 = FIXTURE.replace(
  'variantId="AscendancyGemlingVirtuousBarrier" level="1"',
  'variantId="AscendancyGemlingVirtuousBarrier" level="20"',
);
/** The fixture without Essence of Virtue allocated: nothing grants Virtuous Barrier. */
const FIXTURE_UNALLOCATED = FIXTURE.replace('nodes="34882,11641"', 'nodes="34882"');

/** The removed group's line (the fixture without Essence of Virtue allocated). */
const REMOVED =
  'PoB dropped Precision I, Clarity I with the group "Virtuous Barrier": the passive Essence of Virtue (node 11641), ' +
  "which grants its skill, isn't allocated, so PoB removed the group.";
/** PoB 0.25's granted groups of the fixture, each keeping its supports (`grantedGroups`). */
const KEPT = {
  'Tree:11641': ['VirtuousBarrierPlayer', 'SupportPrecisionPlayer', 'SupportClarityPlayer'],
  'Item:1:Stoic Sceptre': ['DisciplinePlayer', 'SupportPrecisionPlayerTwo', 'SupportClarityPlayerTwo'],
};

/** The reply's D-398 lines. */
function droppedLines(text: string): string[] {
  return text.split('\n').filter((line) => /^Warning: (in \S+, )?PoB dropped /.test(line));
}

engineDescribe('D-398: a load names the supports PoB drops from a granted group', () => {
  let f: SessionFixture;

  beforeAll(async () => {
    expect(FIXTURE_LEVEL_20).not.toBe(FIXTURE);
    expect(FIXTURE_UNALLOCATED).not.toBe(FIXTURE);
    f = await startSessionFixture({
      testActions: true,
      files: {
        'grenadator.xml': GOLDEN_XML,
        'granted-supports.xml': FIXTURE,
        'granted-copy.xml': FIXTURE,
        'granted-supports-l20.xml': FIXTURE_LEVEL_20,
        'granted-unallocated.xml': FIXTURE_UNALLOCATED,
        'changing.xml': GOLDEN_XML,
      },
    });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  });

  /** The engine's granted groups (source → their gems' skill ids), as PoB holds them. */
  async function grantedGroups(): Promise<Record<string, string[]>> {
    const code = `
      local out = {}
      for _, g in ipairs(build.skillsTab.socketGroupList) do
        if g.source then
          local gems = {}
          for _, gem in ipairs(g.gemList) do table.insert(gems, gem.skillId) end
          out[g.source] = gems
        end
      end
      return out`;
    const { value } = await f.session.run({ tool: 'test:granted-group', kind: 'read' }, async (ctx) => {
      return (await ctx.client.request('__test_eval', { code })).result as Record<string, string[]>;
    });
    return value;
  }

  /** The active skills PoB calculates (each one's effects: the skill, then its supports), as PoB holds them. */
  async function activeSkills(): Promise<string[]> {
    const code = `
      local out = {}
      for _, s in ipairs(build.calcsTab.mainEnv.player.activeSkillList) do
        local names = {}
        for _, e in ipairs(s.effectList or {}) do names[#names + 1] = tostring(e.grantedEffect and e.grantedEffect.name) end
        out[#out + 1] = table.concat(names, '+')
      end
      return out`;
    const { value } = await f.session.run({ tool: 'test:granted-group', kind: 'read' }, async (ctx) => {
      return (await ctx.client.request('__test_eval', { code })).result as string[];
    });
    return value;
  }

  it(
    'D-398: lua_load_build of a file whose granted groups hold supports: PoB 0.25 keeps and calculates them, and the load names nothing',
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'granted-supports.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      expect(await grantedGroups()).toEqual(KEPT);
      expect(await activeSkills()).toEqual(['Flash Grenade+Heft', 'Virtuous Barrier+Precision I+Clarity I', 'Discipline+Precision II+Clarity II']);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-398: a granted gem whose level differs from the grant keeps its group and supports too',
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'granted-supports-l20.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      expect(await grantedGroups()).toEqual(KEPT);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-398: a group whose passive isn't allocated is removed: its line says so, and doesn't name the granted skill",
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'granted-unallocated.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([`Warning: ${REMOVED}`]);
      expect(await grantedGroups()).toEqual({ 'Item:1:Stoic Sceptre': KEPT['Item:1:Stoic Sceptre'] });
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-398: lua_reload_build and import_build (a PoB code) name it too',
    async () => {
      await f.call('lua_load_build', { build_name: 'granted-unallocated.xml' });
      const reload = await f.call('lua_reload_build', {});
      expect(reload.isError).toBe(false);
      expect(droppedLines(reload.text)).toEqual([`Warning: ${REMOVED}`]);

      const imported = await f.call('import_build', { source: encodePobCode(FIXTURE_UNALLOCATED) });
      expect(imported.isError).toBe(false);
      expect(droppedLines(imported.text)).toEqual([`Warning: ${REMOVED}`]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-398: the session's reload of a file changed on disk names it",
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'changing.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      writeBuild(path.join(f.builds, 'changing.xml'), FIXTURE_UNALLOCATED);
      const read = await f.call('lua_get_build_info', {});
      expect(read.isError).toBe(false);
      expect(read.text).toContain('Reloaded changing.xml');
      expect(droppedLines(read.text)).toEqual([`Warning: ${REMOVED}`]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-398: a temporary load of the file (analyze_build) names it and the file, and the working build's next call doesn't",
    async () => {
      await f.call('lua_load_build', { build_name: 'grenadator.xml' });
      const analysis = await f.call('analyze_build', { build_name: 'granted-unallocated.xml' });
      expect(analysis.isError).toBe(false);
      expect(droppedLines(analysis.text)).toEqual([`Warning: in granted-unallocated.xml, ${REMOVED}`]);
      const next = await f.call('lua_get_build_info', {});
      expect(droppedLines(next.text)).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-398: compare_builds of two files gives each file's lines, told apart by the file",
    async () => {
      await f.call('lua_load_build', { build_name: 'grenadator.xml' });
      const comparison = await f.call('compare_builds', { build1: 'granted-unallocated.xml', build2: 'granted-copy.xml' });
      expect(comparison.isError).toBe(false);
      expect(droppedLines(comparison.text)).toEqual([`Warning: in granted-unallocated.xml, ${REMOVED}`]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-398: a build whose granted group holds no support (the golden build) gets no line',
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      // PoB 0.25 adds the crossbow's default attack as a granted group of its own.
      expect(await grantedGroups()).toEqual({ 'Tree:11641': ['VirtuousBarrierPlayer'], 'Default Attack': ['MeleeCrossbowPlayer'] });
    },
    ENGINE_TIMEOUT,
  );
});

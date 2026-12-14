/**
 * WU-102's fix round (B1; D-426, §24.2, PG-74) on PoB 0.25: a group on a weapon set has no slot, only PoB's set flags, so
 * a weapon's granted skill takes none of its supports, and V1's `weapon-skill-supports` is no longer reported. In process
 * and engine-required.
 *
 * PG-74 was PoB 0.23's: an item-granted skill's group took the supports of every group in the same slot. PoB 0.25 gives an
 * ordinary group no slot (`Classes/SkillsTab.lua:311-313`); its `set1`/`set2`/`set3` say which weapon sets use it. A group
 * that still has a slot (an older file) has its supports copied into that slot item's granted group
 * (`Modules/CalcSetup.lua` migrateLegacySlotSupports), from PoB 0.26 also into a default attack its implicit names (the
 * spear's Spear Throw), which the test uses to show what a slot would do.
 *
 * The fixture is `tests/fixtures/plans/weapon-set-slots/plan.json`, written from the pinned game data: a Warrior / Titan at
 * level 80 (the tree of `tests/fixtures/plans/weapon-sets`' stage 1), one group of Rapid Assault and Brutality I (a
 * support), four endgame stages with no variant:
 * - `on`: a Hardwood Spear in Weapon 1 (a spear's default attack is Spear Throw, `Data/CharacterMeleeSkills.lua`) and
 *   nothing in Weapon 2; the group on set 1 (`weaponSet: 1`). `off`: the same with no `weaponSet`.
 * - `fb`: the spear and a Splintered Tower Shield in Weapon 2 ("Grants Skill: Raise Shield", `Data/Bases/shield.lua`);
 *   the group on set 1. `fbn`: the same with no `weaponSet`.
 * Every expected value comes from PoB itself (the group's slot and set flags, the set PoB uses it on with each set active,
 * its own figure for Spear Throw as the main skill, with the group as compiled and with a slot), or from the record of the
 * plan without `weaponSet`.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { CompileRecord } from '../../src/plan/record';

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'plans', 'weapon-set-slots', 'plan.json');
const ENGINE_TIMEOUT = 600_000;
const ON = 'A group on set 1 beside a spear (L80) {on}';
const FB = 'A group on set 1 beside a spear and a shield (L80) {fb}';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

engineDescribe('WU-102 fix round on PoB 0.25: a group on a weapon set has no slot, so no granted skill takes its supports', () => {
  let f: SessionFixture;
  let record: CompileRecord;

  async function lua<T>(code: string): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:weapon-set-slots-query', kind: 'read' }, async (ctx) => {
      const reply = await ctx.client.request('__test_eval', { code });
      return reply.result as T;
    });
    return value;
  }

  /**
   * A loadout's plan group as PoB holds it (its slot, its set flags, and the set PoB uses it on with set 1 and with set 2
   * active) and Spear Throw's TotalDPS as the main skill, PoB's own group for the spear's granted skill: with the plan
   * group as the compile made it, and with it given the slot `moveTo` (then put back).
   */
  async function pob(loadout: string, moveTo?: string): Promise<Json> {
    return lua(`
      local l = build:GetLoadoutByName(${JSON.stringify(loadout)})
      build:SetActiveLoadout(l)
      build.characterLevel = 80
      build.characterLevelAutoMode = false
      build.configTab:BuildModList()
      local set = build.itemsTab.activeItemSet
      local priorMain = build.mainSocketGroup
      local function rebuild()
        wipeGlobalCache()
        build.buildFlag = true
        build.calcsTab:BuildOutput()
      end
      rebuild()
      local plan, spear
      for i, g in ipairs(build.skillsTab.socketGroupList) do
        if not g.source and not plan then plan = g end
        if g.source and g.gemList[1] and g.gemList[1].nameSpec == 'Spear Throw' then spear = i end
      end
      local out = { slot = plan.slot or '', sets = { plan.set1 ~= false, plan.set2 ~= false }, using = {} }
      for _, two in ipairs({ false, true }) do
        set.weaponSet = two and 2 or 1
        rebuild()
        out.using[two and 'two' or 'one'] = build.skillsTab:GetSocketGroupWeaponSet(plan)
      end
      set.weaponSet = 1
      local function spearDps()
        build.mainSocketGroup = spear
        build.skillsTab.socketGroupList[spear].mainActiveSkill = 1
        rebuild()
        return build.calcsTab.mainOutput.TotalDPS
      end
      out.spear = spear ~= nil
      if spear then
        out.spearDps = spearDps()
        ${moveTo === undefined ? '' : `local was, wasGems = plan.slot, {}
        for k, g in ipairs(build.skillsTab.socketGroupList[spear].gemList) do wasGems[k] = g end
        plan.slot = ${JSON.stringify(moveTo)}
        out.movedDps = spearDps()
        out.movedGems = {}
        for k, g in ipairs(build.skillsTab.socketGroupList[spear].gemList) do out.movedGems[k] = g.nameSpec end
        plan.slot = was
        local sg = build.skillsTab.socketGroupList[spear]
        for k = #sg.gemList, 1, -1 do sg.gemList[k] = wasGems[k] end`}
      end
      build.mainSocketGroup = priorMain
      rebuild()
      return out`);
  }

  /** A stage's breakdown entries for Spear Throw, by key, as the record holds them. */
  const spearEntries = (id: string) =>
    Object.fromEntries(Object.entries(record.stages[id].skillOutputs).filter(([, e]) => e.skill === 'Spear Throw'));

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    const made = await f.call('guide_run', { new_run: 'weapon-set-slots' });
    if (made.isError) throw new Error(`guide_run failed: ${made.text}`);
    const abs = /^Created run folder (.+)$/m.exec(made.text)![1];
    const planPath = /^plan_path for this run: (\S+)$/m.exec(made.text)![1];
    fs.copyFileSync(FIXTURE, path.join(f.guides, planPath));
    const out = await f.call('compile_plan', { plan_path: planPath, measure_only: true });
    if (out.isError) throw new Error(`compile_plan failed: ${out.text}`);
    record = JSON.parse(fs.readFileSync(path.join(abs, 'compile-record.json'), 'utf8')) as CompileRecord;
  }, ENGINE_TIMEOUT);

  afterAll(async () => f?.close(), 60_000);

  it(
    'beside a spear, whose Spear Throw is granted, a group on set 1 has no slot: PoB flags it to set 1 alone and uses it on set 1 with either set active',
    async () => {
      const on = await pob(ON);
      expect({ slot: on.slot, sets: on.sets, using: on.using, spear: on.spear }).toEqual({
        slot: '',
        sets: [true, false],
        using: { one: 1, two: 1 },
        spear: true,
      });
    },
    ENGINE_TIMEOUT,
  );

  it(
    "the spear's Spear Throw keeps the figure it has in the same plan without weaponSet; given a slot in the spear's hand, as an older file's group has, PoB 0.26 copies the group's support into Spear Throw",
    async () => {
      const on = spearEntries('on');
      expect(Object.keys(on).length).toBeGreaterThan(0);
      expect(on).toEqual(spearEntries('off'));
      // PoB's own Spear Throw as compiled equals the record's: the compiled group has no slot (the test above), so it
      // supports nothing of the spear's. Given the spear's slot, PoB 0.26 copies the group's support into Spear Throw: a
      // default attack the item's implicit names ("Grants Skill: Spear Throw") carries the item as its legacy source
      // (`Modules/CalcSetup.lua`'s Default Attack grants, `legacySource`/`legacySlot`), and migrateLegacySlotSupports runs
      // for `grantedSkill.sourceItem and slotName or legacySource and legacySlot` ("Equipment defaults can inherit supports
      // from a different slot"). PoB 0.25 ran it for `grantedSkill.sourceItem` alone, so a default attack took none.
      const pobOn = await pob(ON, 'Weapon 1');
      const key = Object.keys(on).find((k) => k.endsWith('p1'))!;
      expect(Math.abs(pobOn.spearDps - on[key].fields.TotalDPS)).toBeLessThanOrEqual(1e-9 * Math.max(1, pobOn.spearDps));
      expect(pobOn.spearDps).toBeGreaterThan(0);
      expect(pobOn.movedGems).toEqual(['Spear Throw', 'Brutality I']);
      expect(pobOn.movedDps).toBeGreaterThan(pobOn.spearDps);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "with a spear and a shield, both granting a skill, the group has no slot, V1 reports nothing, and Spear Throw's figure is the same plan's without weaponSet",
    async () => {
      const fb = await pob(FB);
      expect({ slot: fb.slot, sets: fb.sets }).toEqual({ slot: '', sets: [true, false] });
      const found = (id: string) => (record.stages[id].v1?.findings ?? []).filter((x) => x.code === 'weapon-skill-supports');
      for (const id of ['on', 'off', 'fb', 'fbn']) expect({ id, found: found(id) }).toEqual({ id, found: [] });
      const key = Object.keys(spearEntries('fb')).find((k) => k.endsWith('p1'))!;
      expect(spearEntries('fb')[key].fields.TotalDPS).toBe(spearEntries('fbn')[key].fields.TotalDPS);
    },
    ENGINE_TIMEOUT,
  );

  it('stages with the same groups share a skill set whatever their weapons grant; a weaponSet keeps its own', () => {
    const skillSets = record.sets.filter((s) => s.kind === 'skill').map((s) => [...s.stages].sort());
    expect(skillSets).toContainEqual(['fb', 'on']);
    expect(skillSets).toContainEqual(['fbn', 'off']);
  });
});

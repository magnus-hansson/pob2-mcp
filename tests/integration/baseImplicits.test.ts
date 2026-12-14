/**
 * WU-108 (amendment 10 §10, D-435; AC-P78): the compiler fills a base's implicits on an item written without an
 * `Implicits:` line, as PoB's own rare list and crafting window do; a text with an `Implicits:` line and a unique are
 * kept as written; a base whose implicit has variants isn't filled, and V1 reports `implicit-variant`. In process and
 * engine-required.
 *
 * The fixture is `tests/fixtures/plans/base-implicits/plan.json`, written from the pinned game data: a Warrior / Titan at
 * level 80 (the tree of `tests/fixtures/plans/weapon-set-slots`), one group of Rapid Assault, four endgame stages:
 * - `bare`: a Hardwood Spear (`Data/Bases/spear.lua`, implicit "Grants Skill: Spear Throw") and a Ruby Ring
 *   (`Data/Bases/ring.lua`, implicit "+(20-30)% to Fire Resistance"), each written as a bare base;
 * - `zero`: the same two written with `Implicits: 0`;
 * - `unique`: Cracklecreep, a unique Ruby Ring (`Data/Uniques/ring.lua`), written without an `Implicits:` line;
 * - `variant`: beside `zero`'s items, a bare Portent Amulet, whose implicit has variants (`Data/Bases/amulet.lua`'s
 *   `variantList`).
 * The spear's "Grants Skill: Spear Throw" is display-only (`Modules/ModParser.lua:3679`): every spear gets Spear Throw as
 * a default attack (`Data/CharacterMeleeSkills.lua`, source "Default Attack"), implicit or not. At PoB 0.26 a shield's
 * "Grants Skill: Raise Shield" is one too: `Data/CharacterSkillDisplayMods.lua` (new in 0.26) lists it, `Classes/Item.lua`
 * doesn't parse it (`BuildModList`, the `displaySkills` check), and Raise Shield is the default attack of a tower shield
 * (`Data/CharacterMeleeSkills.lua` `Any.TowerShield`), granted even when the item has no implicit
 * (`Modules/ItemTools.lua` `getDisplaySkill`, "Imports and saved items may omit the built-in skill"). So the test adds,
 * in the copy of the plan it compiles, a Splintered Tower Shield (`Data/Bases/shield.lua`) in Weapon 2 and a Withered Wand
 * (`Data/Bases/wand.lua`, implicit "Grants Skill: Level (1-20) Chaos Bolt", which PoB parses into a granted skill) in
 * Weapon 1 Swap, to `bare` (bare bases) and to `zero` (with `Implicits: 0`): the wand's Chaos Bolt is the base implicit's
 * granted skill, the shield's Raise Shield the default attack it now is. The fixture file itself is shared with
 * `tests/unit/v1ImplicitVariant.test.ts`.
 * Every expected value comes from PoB itself: the item its own crafting window makes from the base (ItemsTab:CraftItem,
 * driven through its popup's controls), its parse of the plan's text, its default roll (main.defaultItemAffixQuality),
 * and the compile record.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { CompileRecord } from '../../src/plan/record';

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'plans', 'base-implicits', 'plan.json');
/** The items the test adds, the shield in Weapon 2 and the wand in Weapon 1 Swap: bare bases in `bare`, written with `Implicits: 0` in `zero`. */
const ADDED: Record<string, Array<{ slot: string; text: string }>> = {
  bare: [
    { slot: 'Weapon 2', text: 'Rarity: Normal\nSplintered Tower Shield' },
    { slot: 'Weapon 1 Swap', text: 'Rarity: Normal\nWithered Wand' },
  ],
  zero: [
    { slot: 'Weapon 2', text: 'Rarity: Normal\nSplintered Tower Shield\nImplicits: 0' },
    { slot: 'Weapon 1 Swap', text: 'Rarity: Normal\nWithered Wand\nImplicits: 0' },
  ],
};
/** The fixture's plan with the shield and the wand added. */
function testPlan(): Record<string, any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const plan = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  for (const st of plan.stages) if (ADDED[st.id]) st.items.slots.push(...ADDED[st.id]);
  return plan;
}
const ENGINE_TIMEOUT = 600_000;
const LOADOUT: Record<string, string> = {
  bare: 'Bare bases (L80) {bare}',
  zero: 'Implicits written as none (L80) {zero}',
  unique: 'A unique ring (L80) {unique}',
  variant: 'A bare variant amulet (L80) {variant}',
};

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Lua: an item's implicit lines, its granted skills and its mods, comparable across items. */
const ITEM_FACTS = `
  local function facts(item)
    local out = { implicits = {}, explicits = {}, granted = {}, mods = {}, rarity = item.rarity, base = item.baseName }
    for _, l in ipairs(item.implicitModLines or {}) do out.implicits[#out.implicits + 1] = { line = l.line, range = l.range } end
    for _, l in ipairs(item.explicitModLines or {}) do out.explicits[#out.explicits + 1] = { line = l.line, range = l.range } end
    for _, g in ipairs(item.grantedSkills or {}) do out.granted[#out.granted + 1] = { skillId = g.skillId, level = g.level } end
    for _, m in ipairs(item.modList or (item.slotModList and item.slotModList[1]) or {}) do
      if type(m.value) == 'number' then out.mods[#out.mods + 1] = { name = m.name, type = m.type, value = m.value } end
    end
    table.sort(out.mods, function(a, b) return a.name .. a.type < b.name .. b.type end)
    return out
  end`;

engineDescribe("WU-108: a bare base gets its base's implicits, as PoB's own crafted item has them (D-435; AC-P78)", () => {
  let f: SessionFixture;
  let record: CompileRecord;

  async function lua<T>(code: string): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:base-implicits-query', kind: 'read' }, async (ctx) => {
      const reply = await ctx.client.request('__test_eval', { code });
      return reply.result as T;
    });
    return value;
  }

  /** The item a stage's loadout holds in `slot`, as PoB holds it. */
  async function equipped(stage: string, slot: string): Promise<Json> {
    return lua(`${ITEM_FACTS}
      build:SetActiveLoadout(build:GetLoadoutByName(${JSON.stringify(LOADOUT[stage])}))
      local sel = build.itemsTab.activeItemSet[${JSON.stringify(slot)}].selItemId
      local item = sel ~= 0 and build.itemsTab.items[sel] or nil
      return item and facts(item) or { missing = true }`);
  }

  /**
   * PoB's own item crafted from `base` as a Normal item: its crafting window (ItemsTab:CraftItem) opened, its rarity,
   * type and base picked with the popup's own controls, and its Create button pressed, which makes the item from the
   * base (filling the base's implicits) and shows it as the display item.
   */
  async function crafted(base: string): Promise<Json> {
    return lua(`${ITEM_FACTS}
      local itemsTab = build.itemsTab
      local d = build.data
      -- PoB 0.25 (PoE2 1.0) keys data.itemBases by the game's base type id; getItemBase finds a base by its name.
      local wanted = d.getItemBase(${JSON.stringify(base)})
      local typeName = wanted.type .. (wanted.subType and (': ' .. wanted.subType) or '')
      itemsTab:CraftItem()
      local c = main.popups[1].controls
      c.rarity.selIndex = 1
      for i, t in ipairs(d.itemBaseTypeList) do
        if t == typeName then c.type.selIndex = i; c.type.selFunc(i, t) end
      end
      for i, b in ipairs(c.base.list) do
        if b.base == wanted then c.base.selIndex = i end
      end
      c.save.onClick()
      local item = itemsTab.displayItem
      itemsTab:SetDisplayItem(nil)
      return facts(item)`);
  }

  /** PoB's parse of an item text, its quality normalised as PoB's paste path does (ItemsTab:CreateDisplayItemFromRaw). */
  async function parsed(text: string): Promise<Json> {
    return lua(`${ITEM_FACTS}
      local item = require('API.Util').construct('Item', ${JSON.stringify(text)})
      item:NormaliseQuality()
      item:BuildModList()
      return facts(item)`);
  }

  const planItem = (stage: string, slot: string): string => {
    const plan = testPlan() as Json;
    return plan.stages.find((s: Json) => s.id === stage).items.slots.find((s: Json) => s.slot === slot).text;
  };
  const skillGroups = (id: string, skill: string) => Object.values(record.stages[id].skillOutputs).filter((e) => e.skill === skill);
  const raiseShield = (id: string) => skillGroups(id, 'Raise Shield');

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    const made = await f.call('guide_run', { new_run: 'base-implicits' });
    if (made.isError) throw new Error(`guide_run failed: ${made.text}`);
    const abs = /^Created run folder (.+)$/m.exec(made.text)![1];
    const planPath = /^plan_path for this run: (\S+)$/m.exec(made.text)![1];
    fs.writeFileSync(path.join(f.guides, planPath), JSON.stringify(testPlan(), null, 2));
    const out = await f.call('compile_plan', { plan_path: planPath, measure_only: true });
    if (out.isError) throw new Error(`compile_plan failed: ${out.text}`);
    record = JSON.parse(fs.readFileSync(path.join(abs, 'compile-record.json'), 'utf8')) as CompileRecord;
  }, ENGINE_TIMEOUT);

  afterAll(async () => f?.close(), 60_000);

  it(
    "a bare Hardwood Spear and a bare Splintered Tower Shield compile with their base's implicit line, as PoB's own items crafted from the bases, both lines display-only; a bare Withered Wand with its base's Chaos Bolt, the same implicit and granted skill as PoB's own wand",
    async () => {
      const ownSpear = await crafted('Hardwood Spear');
      expect(ownSpear.implicits.map((l: Json) => l.line)).toEqual(['Grants Skill: Spear Throw']);
      const spear = await equipped('bare', 'Weapon 1');
      expect(spear.base).toBe('Hardwood Spear');
      expect(spear.implicits).toEqual(ownSpear.implicits);
      // Display-only at PoB 0.25: the line grants nothing, on PoB's own spear either (Spear Throw is a default attack).
      expect(spear.granted).toEqual(ownSpear.granted);

      const ownShield = await crafted('Splintered Tower Shield');
      expect(ownShield.implicits.map((l: Json) => l.line)).toEqual(['Grants Skill: Raise Shield']);
      const shield = await equipped('bare', 'Weapon 2');
      expect(shield.base).toBe('Splintered Tower Shield');
      expect(shield.implicits).toEqual(ownShield.implicits);
      // Display-only from PoB 0.26, on PoB's own shield too: Raise Shield is the tower shield's default attack.
      expect(shield.granted).toEqual(ownShield.granted);
      expect(shield.granted).toEqual([]);
      expect(raiseShield('bare').some((e) => (e.fields.TotalDPS ?? 0) > 0)).toBe(true);

      const own = await crafted('Withered Wand');
      expect(own.implicits.map((l: Json) => l.line)).toEqual(['Grants Skill: Level (1-20) Chaos Bolt']);
      const wand = await equipped('bare', 'Weapon 1 Swap');
      expect(wand.base).toBe('Withered Wand');
      expect(wand.implicits).toEqual(own.implicits);
      expect(wand.granted).toEqual(own.granted);
      expect(wand.granted.length).toBe(1);
      // PoB's own group for the granted skill was measured.
      expect(skillGroups('bare', 'Chaos Bolt').some((e) => (e.fields.TotalDPS ?? 0) > 0)).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a bare Ruby Ring compiles with its fire resistance at PoB's default roll, the same implicit and mods as PoB's own ring crafted from the base, and the record's fire resistance rises by the mod's value",
    async () => {
      expect(await lua<number>('return main.defaultItemAffixQuality')).toBe(0.5);
      const own = await crafted('Ruby Ring');
      expect(own.implicits).toEqual([{ line: '+(20-30)% to Fire Resistance', range: 0.5 }]);
      const ring = await equipped('bare', 'Ring 1');
      expect(ring.implicits).toEqual(own.implicits);
      expect(ring.mods).toEqual(own.mods);
      const fire = own.mods.find((m: Json) => m.name === 'FireResist');
      expect(fire).toBeDefined();
      // The ring is the stages' only fire resistance: bare holds it, zero (written Implicits: 0) doesn't.
      expect(record.stages.bare.outputs.FireResistTotal - record.stages.zero.outputs.FireResistTotal).toBe(fire.value);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'items written with Implicits: 0 compile as written: no implicit, no Chaos Bolt, the same item as PoB parses the text; the shield still has its default Raise Shield',
    async () => {
      for (const slot of ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Ring 1']) {
        const item = await equipped('zero', slot);
        expect({ slot, implicits: item.implicits, granted: item.granted }).toEqual({ slot, implicits: [], granted: [] });
        const own = await parsed(planItem('zero', slot));
        expect(item.explicits).toEqual(own.explicits);
        expect(item.mods).toEqual(own.mods);
      }
      expect(skillGroups('zero', 'Chaos Bolt')).toEqual([]);
      // PoB 0.26 gives the shield its default attack without the implicit line (Modules/ItemTools.lua getDisplaySkill).
      expect(raiseShield('zero').some((e) => (e.fields.TotalDPS ?? 0) > 0)).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a unique written without an Implicits: line compiles as written: no base implicit is added, the same item as PoB parses the text",
    async () => {
      const ring = await equipped('unique', 'Ring 1');
      const own = await parsed(planItem('unique', 'Ring 1'));
      expect(ring.rarity).toBe('UNIQUE');
      expect(ring.implicits).toEqual([]);
      expect(ring.implicits).toEqual(own.implicits);
      expect(ring.explicits).toEqual(own.explicits);
      expect(ring.mods).toEqual(own.mods);
      expect(ring.mods.some((m: Json) => m.name === 'FireResist')).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a bare Portent Amulet, whose implicit has variants, isn't filled, and V1 reports implicit-variant naming the base and its variants",
    async () => {
      const amulet = await equipped('variant', 'Amulet');
      expect(amulet.implicits).toEqual([]);
      expect(amulet.granted).toEqual([]);
      const variants = await lua<string[]>("return build.data.getItemBase('Portent Amulet').variantList");
      expect(variants.length).toBeGreaterThan(1);
      const found = (id: string) => (record.stages[id].v1?.findings ?? []).filter((x) => x.code === 'implicit-variant');
      const amuletAt = (JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Json).stages
        .find((s: Json) => s.id === 'variant')
        .items.slots.findIndex((s: Json) => s.slot === 'Amulet');
      expect(found('variant')).toEqual([
        expect.objectContaining({
          code: 'implicit-variant',
          data: { slot: 'Amulet', base: 'Portent Amulet', variants, path: `items.slots[${amuletAt}].text` },
        }),
      ]);
      const message = found('variant')[0].message;
      expect(message).toContain('Portent Amulet');
      for (const v of variants) expect(message).toContain(v);
      expect(message).toMatch(/Write the variant's implicit line in the item's text, after an "Implicits: <n>" line$/);
      expect(record.stages.variant.v1?.pass).toBe(false);
      for (const id of ['bare', 'zero', 'unique']) expect({ id, found: found(id) }).toEqual({ id, found: [] });
    },
    ENGINE_TIMEOUT,
  );
});

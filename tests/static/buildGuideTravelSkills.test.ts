/**
 * WU-102 (amendment 9 §24.2; D-426, D-427, C-56): the text half of AC-W81 and the contracts' documentation.
 *
 * - `skills/build-guide/references/stages/R1a.md` searches travel skills by type through `list_gems`' `skill_type`, in a paragraph of its
 *   own, beside WU-100's and WU-101's paragraphs, which stay;
 * - `list_gems`' schema has `skill_type`, and its description says so; `compile_plan`'s description names a group's
 *   weapon set;
 * - `docs/build-guide/plan-reference.md` documents `weaponSet`, the record's `skillOutputsSet2` and the clear measure's
 *   `travel`, and V1's `empty-weapon-set`;
 * - the fix round on PoB 0.25: plan-reference.md gives the set flags (no slot), PG-74 retired with V1's
 *   `weapon-skill-supports`, and the clause on a stage measured with set 2 active (N2); `docs/build-guide/pob-gaps.md`
 *   keeps PG-74, marked retired.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import { getLuaToolSchemas, getTradeToolSchemas } from '../../src/server/toolSchemas';

const REPO = path.resolve(__dirname, '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
/** Text with every run of whitespace one space, so a pinned phrase may wrap. */
const folded = (s: string) => s.replace(/\s+/g, ' ');

describe('AC-W81: R1a searches travel skills by type (D-427)', () => {
  const r1a = folded(read('skills', 'build-guide', 'references', 'stages', 'R1a.md'));

  it('names the list_gems call with skill_type "Travel", and says a gem tag is not a skill type', () => {
    expect(r1a).toContain('**Travel skills, by skill type** (D-427).');
    expect(r1a).toContain('`mcp__pob2__list_gems {skill_type: "Travel"}` lists every gem whose skill has the Travel type');
    expect(r1a).toMatch(/A gem tag \(`warcry`, `travel`\) isn't a skill type: tags go in `tag`\./);
    expect(r1a).toMatch(/an unknown name fails and lists them/);
    expect(r1a).toContain('(`measures.clearSpeed.travel`)');
  });

  it("keeps WU-100's and WU-101's paragraphs", () => {
    expect(r1a).toContain("**PoB's source, for how it computes only** (D-425).");
    expect(r1a).toContain('- **Weapon sets** (D-426): every card\'s identity has the line `Weapon sets:`');
    expect(r1a).toContain('`mcp__pob2__lookup_game_data {mode: "base", slot: <item type>, level?}`');
  });
});

describe("the tools' descriptions (C-56, §24.2)", () => {
  type Tool = { name: string; description: string; inputSchema: unknown };
  const tools: Record<string, Tool> = Object.fromEntries((getLuaToolSchemas() as Tool[]).map((t) => [t.name, t]));

  it('list_gems takes skill_type, a string, and its description says what it keeps', () => {
    const props = (tools.list_gems.inputSchema as { properties: Record<string, { type: string; description: string }> }).properties;
    expect(props.skill_type.type).toBe('string');
    expect(props.skill_type.description).toMatch(/PoB skill type, by name, case ignored/);
    expect(props.skill_type.description).toMatch(/an unknown name fails and lists PoB's skill types/);
    expect(tools.list_gems.description).toMatch(/skill_type lists the gems whose skill has one of PoB's skill types, such as 'Travel'/);
    expect(tools.list_gems.description.length).toBeLessThanOrEqual(2048);
  });

  it("compile_plan's description names a group's weapon set", () => {
    expect(tools.compile_plan.description).toContain("its skill groups each on weapon set 1, 2 or both (a group's weaponSet)");
    expect(tools.compile_plan.description.length).toBeLessThanOrEqual(2048);
  });

  it("AC-K86 (WU-138): compile_plan's and find_upgrades' descriptions stay within AC-F15's 2,048 characters with amendment 14's inputs, which their parameter schemas describe", () => {
    const trade: Record<string, Tool & { inputSchema: { properties: Record<string, { description?: string }> } }> = Object.fromEntries(
      (getTradeToolSchemas() as Array<Tool & { inputSchema: { properties: Record<string, { description?: string }> } }>).map((t) => [t.name, t]),
    );
    const compile = tools.compile_plan as Tool & { inputSchema: { properties: Record<string, { description?: string }> } };
    expect(compile.description.length).toBeLessThanOrEqual(2048);
    expect(trade.find_upgrades.description.length).toBeLessThanOrEqual(2048);
    for (const k of ['read_back', 'adopt', 'notes_path', 'trade_links']) {
      expect({ k, described: (compile.inputSchema.properties[k]?.description ?? '').length > 0 }).toEqual({ k, described: true });
    }
    expect(trade.find_upgrades.inputSchema.properties.link_only?.description).toMatch(/send no trade request/);
  });
});

describe('plan-reference.md documents the weapon set, skillOutputsSet2, travel and empty-weapon-set (D-426, D-427)', () => {
  const ref = folded(read('docs', 'build-guide', 'plan-reference.md'));

  it('the field row, the version note, the slots and the record key', () => {
    expect(ref).toMatch(/\| `stages\[\]\.skills\.groups\[\]\.weaponSet` \| `1` or `2` \| no \| The weapon set the group is on/);
    expect(ref).toContain("(M-22, D-426) a group's weapon set, `weaponSet` (`stages[].skills.groups[]`)");
    expect(ref).toContain("the compiler gives it PoB 0.25's set flags for that set alone (`set1`/`set2`/`set3` on the group, no slot)");
    expect(ref).toContain('the record gains `stages.<id>.skillOutputsSet2` beside `skillOutputs`');
    expect(ref).toContain('keyed as `skillOutputs` is');
    expect(ref).toContain("V1 reports a group on a set whose weapon slots are both empty as `empty-weapon-set`");
    // PoB 0.23's slot pick is gone.
    expect(ref).not.toContain('unless the item there grants a skill, then its off-hand');
  });

  it("the fix round on PoB 0.25: no slot, PG-74 retired with weapon-skill-supports, and a stage measured with set 2 active (N2)", () => {
    expect(ref).toContain("(PG-74, retired with PoB 0.25), and V1's `weapon-skill-supports` is gone with it");
    expect(ref).not.toContain('reports `weapon-skill-supports`, naming');
    expect(ref).toContain('except on a stage measured with set 2 active (`items.useSecondWeaponSet` true), where both maps are set 2\'s and no figure is measured on set 1');
    expect(ref).toContain('a clear group with `weaponSet: 2` is read from `skillOutputsSet2`');
  });

  it("the clear measure's travel", () => {
    expect(ref).toContain('**`clearSpeed.travel`** (D-427) is the stage\'s travel skill, beside the movement speed: `{group, skill, usesPerSecond}`');
    expect(ref).toContain('It is `null` when the stage has no such skill.');
  });
});

describe('the fix round: PG-74 in pob-gaps.md (B1), retired with PoB 0.25', () => {
  const gaps = folded(read('docs', 'build-guide', 'pob-gaps.md'));

  it('keeps the entry, marked retired, and names why', () => {
    expect(gaps).toContain("- **PG-74, an item's granted skill takes the supports of every group in its slot.** bug, confirmed in code");
    expect(gaps).toContain('**Retired with PoB 0.25.0 (2026-12-11):** a socket group has no slot any more');
  });
});


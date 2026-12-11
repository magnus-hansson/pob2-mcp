/**
 * V1's `tree-shape` (WU-66, D-360; AC-P65): engine-required, in process.
 *
 * The rule (I-3, in the user's words: "the build can't have two unconnected ranger start nodes or two
 * unconnected sorceress start nodes"): each start holds at most one tree, a loop through two of its exits being
 * one tree (D-364), an alternate start (on the 1.0 tree, Path of the Sorceress: an option of the Pathfinder's Path
 * Seeker, 16433, D-526) holds one only while that option is chosen on an allocated node, and the ascendancy nodes form
 * one tree with their start. PoB enforces none of it.
 *
 * The shapes are run A's (the 2026-10-11 recorded run, Ranger/Pathfinder), committed as
 * `tests/fixtures/plans/run-a-trees/plan.json`: its stages 2 and 5 whole, with the ledger, prices and claims
 * emptied, moved onto the 1.0 tree by `scripts/retree-fixtures.mjs` (0.5's Path of the Sorceress node 12795 became
 * Path Seeker's option 12795). Every plan here is one stage of it, compiled measure-only through `compile_plan` in a run
 * folder `guide_run {new_run}` made. Expectations come from the plan, run A's stage 1 (the tree off exit 56651) and the
 * pinned newest tree's data read here, never from the check's own output.
 *
 * A Sorceress tree without Path of the Sorceress chosen, and an ascendancy node cut off from 1583, can't be compiled: PoB prunes
 * nodes that reach no start (PassiveSpec.lua:1762-1786), so `check_tree`'s connectivity defect (D-213) refuses
 * the plan before any stage is built, and V1 never runs. For those two, the test asserts the refusal and runs
 * V1's `checkTreeShape` over the trees `check_tree` computed for the stage (`compile_check`'s `trees`, read
 * through the engine session), which is what `compile_plan` hands V1.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import { checkStageOf } from '../../src/plan/compiler';
import { checkTreeShape } from '../../src/plan/checks/v1';
import type { StageTrees } from '../../src/engine/schemas';
import type { Stage } from '../../src/plan/schema';
import type { CompileRecord, Finding } from '../../src/plan/record';
import { readTreeRaw, treeVersionsIn } from '../../src/services/treeFile';

const REPO = path.resolve(__dirname, '..', '..');
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'plans', 'run-a-trees', 'plan.json');
const TREE_DATA = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src', 'TreeData');
const ENGINE_TIMEOUT = 300_000;

type Json = Record<string, any>;
const fixturePlan = (): Json => JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const stageOf = (plan: Json, id: string): Json => plan.stages.find((s: Json) => s.id === id);
/** A plan holding only stage `id`, so no predecessor's continuity applies. */
const onlyStage = (plan: Json, stage: Json): Json => ({ ...plan, stages: [stage] });
const sorted = (xs: Iterable<number>) => [...xs].sort((a, b) => a - b);

/** Run A's stage 1 (plan.json, stage "1"): the 7 nodes off the Ranger start's exit 56651. */
const RUN_A_STAGE_1 = [56651, 35234, 35660, 18548, 28992, 22795, 42781];

// ---------------------------------------------------------------------------------------------------
// The pin's newest tree, as the compile measures on it

const TREE: Json = readTreeRaw(TREE_DATA, treeVersionsIn(TREE_DATA).pop()!) as Json;
const links = new Map<number, Set<number>>();
for (const [id, node] of Object.entries<Json>(TREE.nodes)) {
  for (const c of node.connections ?? []) {
    const [a, b] = [Number(id), Number(c.id)];
    if (!(String(b) in TREE.nodes)) continue;
    if (!links.has(a)) links.set(a, new Set());
    if (!links.has(b)) links.set(b, new Set());
    links.get(a)!.add(b);
    links.get(b)!.add(a);
  }
}
const nodeOf = (id: number): Json => TREE.nodes[String(id)];
const isStart = (id: number) => nodeOf(id).classesStart !== undefined || nodeOf(id).isAscendancyStart === true;
const classStart = (name: string): number =>
  Number(Object.entries<Json>(TREE.nodes).find(([, n]) => (n.classesStart ?? []).includes(name))![0]);
const mainLinks = (id: number) => sorted([...links.get(id)!].filter((o) => !isStart(o) && nodeOf(o).ascendancyName === undefined));

const RANGER_START = classStart('Ranger');
const SORCERESS_START = classStart('Sorceress');
/** The Pathfinder's Path Seeker (D-526) and its option that opens the Sorceress start, by effect id. */
const PATH_SEEKER = 16433;
const PATH_OF_THE_SORCERESS = 12795;
const PATH_OF_THE_WARRIOR = 57253;
const PATHFINDER_START = Number(
  Object.entries<Json>(TREE.nodes).find(([, n]) => n.isAscendancyStart === true && n.ascendancyName === 'Pathfinder')![0],
);

/** The components of `ids` over the tree's links, start nodes joining nothing; each sorted. */
function components(ids: readonly number[]): number[][] {
  const member = new Set(ids.filter((id) => !isStart(id)));
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const id of member) {
    if (seen.has(id)) continue;
    seen.add(id);
    const comp: number[] = [];
    const queue = [id];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      comp.push(cur);
      for (const o of links.get(cur) ?? []) if (member.has(o) && !seen.has(o)) (seen.add(o), queue.push(o));
    }
    out.push(sorted(comp));
  }
  return out;
}

engineDescribe('WU-66: V1 tree-shape on run A\'s trees (D-360, AC-P65)', () => {
  let f: SessionFixture;
  let runs = 0;

  async function newRun(plan: Json): Promise<{ abs: string; plan: string }> {
    runs += 1;
    const out = await f.call('guide_run', { new_run: `shapes-${runs}` });
    if (out.isError) throw new Error(`guide_run failed: ${out.text}`);
    const abs = /^Created run folder (.+)$/m.exec(out.text)![1];
    const planPath = /^plan_path for this run: (\S+)$/m.exec(out.text)![1];
    fs.writeFileSync(path.join(f.guides, planPath), `${JSON.stringify(plan, null, 2)}\n`);
    return { abs, plan: planPath };
  }

  /** A measure-only compile through the tool: its text, error flag and (when it compiled) the record and saved file. */
  async function measure(plan: Json): Promise<{ isError: boolean; text: string; record?: CompileRecord; xml?: string }> {
    const r = await newRun(plan);
    const out = await f.call('compile_plan', { plan_path: r.plan, measure_only: true });
    if (out.isError) return { isError: true, text: out.text };
    const record = JSON.parse(fs.readFileSync(path.join(r.abs, 'compile-record.json'), 'utf8')) as CompileRecord;
    return { isError: false, text: out.text, record, xml: fs.readFileSync(path.join(r.abs, 'compiled-build.xml'), 'utf8') };
  }

  /** `compile_check` on one stage, through the engine session (it changes nothing). */
  async function checkOf(plan: Json, stage: Json) {
    const { value } = await f.session.run({ tool: 'test:tree-shape', kind: 'read' }, (ctx) =>
      ctx.client.compileCheck({ className: plan.roll.className, ascendancy: plan.roll.ascendancy, stages: [checkStageOf(stage as Stage)] }),
    );
    return value;
  }

  /** `compile_check`'s trees for one stage. */
  async function treesOf(plan: Json, stage: Json): Promise<StageTrees> {
    const value = await checkOf(plan, stage);
    expect(value.trees).toHaveLength(1);
    return value.trees[0];
  }

  const v1Of = (record: CompileRecord, id: string, code: string): Finding[] =>
    (record.stages[id].v1?.findings ?? []).filter((x) => x.code === code);

  /** Stage 5 without run A's stage-1 tree: the class tree off 13828 and the Sorceress tree off 4739, Path of the Sorceress chosen. */
  function classAndSorceress(plan: Json): Json {
    const stage = structuredClone(stageOf(plan, '5'));
    stage.tree.nodes = stage.tree.nodes.filter((n: number) => !RUN_A_STAGE_1.includes(n));
    stage.tree.attributeChoices = stage.tree.attributeChoices.filter((c: Json) => !RUN_A_STAGE_1.includes(c.node));
    return stage;
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  }, 60_000);

  it('the fixture holds run A\'s shapes: stage 2 has two trees off the Ranger start, stage 5 a third off the Sorceress start with Path of the Sorceress chosen', () => {
    const plan = fixturePlan();
    expect(plan.roll).toMatchObject({ className: 'Ranger', ascendancy: 'Pathfinder' });
    expect(mainLinks(RANGER_START)).toEqual([13828, 56651]);
    expect(mainLinks(SORCERESS_START)).toEqual([4739, 44871]);
    // Path Seeker joins no main-tree node; its option opens the Sorceress start.
    expect(mainLinks(PATH_SEEKER)).toEqual([]);
    const option = (nodeOf(PATH_SEEKER).options as Json[]).find((o) => o.effectId === PATH_OF_THE_SORCERESS)!;
    expect(option.stats).toContain("Can Allocate Passive Skills from the Sorceress's starting point");
    expect(stageOf(plan, '5').tree.variantChoices).toContainEqual({ node: PATH_SEEKER, option: PATH_OF_THE_SORCERESS });
    const two = components(stageOf(plan, '2').tree.nodes);
    expect(two.map((c) => c.length).sort((a, b) => a - b)).toEqual([7, 12]);
    expect(two).toContainEqual(sorted(RUN_A_STAGE_1));
    const five = components(classAndSorceress(plan).tree.nodes);
    expect(five.map((c) => [c.includes(13828), c.includes(4739)])).toEqual(expect.arrayContaining([[true, false], [false, true]]));
    expect(five).toHaveLength(2);
    expect(stageOf(plan, '5').tree.ascendancyNodes).toContain(PATH_SEEKER);
  });

  it(
    'AC-P65: two trees off one Ranger start (run A stage 2) give tree-shape naming the stage, the Ranger start and each tree\'s nodes',
    async () => {
      const plan = fixturePlan();
      const stage = stageOf(plan, '2');
      const { isError, text, record } = await measure(onlyStage(plan, stage));
      expect(isError).toBe(false);
      const other = sorted(stage.tree.nodes.filter((n: number) => !RUN_A_STAGE_1.includes(n)));
      const found = v1Of(record!, '2', 'tree-shape');
      expect(found).toHaveLength(1);
      expect(found[0].data).toEqual({
        stage: '2',
        rule: 'one-tree-per-start',
        start: RANGER_START,
        startName: 'Ranger',
        trees: expect.arrayContaining([
          { exits: [56651], nodes: sorted(RUN_A_STAGE_1) },
          { exits: [13828], nodes: other },
        ]),
      });
      expect((found[0].data as Json).trees).toHaveLength(2);
      expect(found[0].message).toContain(`stage 2: the Ranger start (${RANGER_START}) holds 2 trees`);
      for (const n of stage.tree.nodes) expect(found[0].message).toMatch(new RegExp(`\\b${n}\\b`));
      // Run A's stage 2 passed V1 otherwise; the shape fails it now, and the text prints the finding. WU-137 (amendment 14
      // §11, §25: an old plan may get findings it didn't): three of its rares' lines are over what their bases roll at
      // Candlemass's area level 15 (Data/ModItem.lua), V1's affix-cap: the bow's "Adds 2 to 22 Lightning Damage" (bows'
      // LocalLightningDamage "Adds 1 to (13-19)"), and the helmet's and body's maximum Life (IncreasedLife's 29; the life
      // hybrids also write a % defence line these items lack).
      expect(record!.stages['2'].v1!.findings.map((x) => x.code)).toEqual(['tree-shape', 'affix-cap', 'affix-cap', 'affix-cap']);
      expect(record!.stages['2'].v1!.findings.slice(1).map((x) => [x.data!.slot, x.data!.line, x.data!.cap, x.data!.itemLevel])).toEqual([
        ['Weapon 1', 'Adds 2 to 22 Lightning Damage', [1, 19], 15],
        ['Helmet', '+30 to maximum Life', [29], 15],
        ['Body Armour', '+34 to maximum Life', [29], 15],
      ]);
      expect(record!.stages['2'].v1!.pass).toBe(false);
      expect(text).toContain(`  - tree-shape: ${found[0].message}`);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-P65: a class tree plus a Sorceress tree with Path of the Sorceress chosen passes',
    async () => {
      const plan = fixturePlan();
      const stage = classAndSorceress(plan);
      const { isError, text, record, xml } = await measure(onlyStage(plan, stage));
      expect(text).not.toMatch(/- tree-shape:/);
      expect(isError).toBe(false);
      expect(v1Of(record!, '5', 'tree-shape')).toEqual([]);
      expect(record!.stages['5'].v1!.pass).toBe(true);
      // D-526: PoB took the choice (set_tree's SwitchVariantNode) and kept the Sorceress-side tree through its import, and
      // the saved file holds the choice as PoB writes it.
      const spec = /<Spec\b[^>]*>[\s\S]*?<\/Spec>/.exec(xml!)![0];
      const saved = /\bnodes="([^"]*)"/.exec(spec)![1].split(',').map(Number);
      const sorceressTree = components(stage.tree.nodes).find((c) => c.includes(4739))!;
      expect(saved).toEqual(expect.arrayContaining([...sorceressTree, PATH_SEEKER]));
      const variants = [...spec.matchAll(/<VariantOverride\b([^>]*)\/>/g)].map((m) =>
        Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((x) => [x[1], Number(x[2])])));
      expect(variants).toContainEqual({ nodeId: PATH_SEEKER, effectId: PATH_OF_THE_SORCERESS });
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-526: compile_check refuses a multiple-choice node with no choice, a choice on another node and an option the node lacks',
    async () => {
      const plan = fixturePlan();
      const base = classAndSorceress(plan);
      const noChoice = structuredClone(base);
      noChoice.tree.variantChoices = base.tree.variantChoices.filter((c: Json) => c.node !== PATH_SEEKER);
      const missing = await checkOf(plan, noChoice);
      expect(missing.defects).toContainEqual(expect.stringMatching(
        new RegExp(`^stage 5: multiple-choice node ${PATH_SEEKER} \\(Path Seeker\\) has no variant choice: .*${PATH_OF_THE_SORCERESS} \\(Path of the Sorceress\\)`),
      ));

      const wrongNode = structuredClone(base);
      wrongNode.tree.variantChoices = [...base.tree.variantChoices, { node: 49503, option: PATH_OF_THE_SORCERESS }];
      expect((await checkOf(plan, wrongNode)).defects).toContainEqual(
        expect.stringMatching(/^stage 5: node 49503 \(.*\) has a variant choice but is not a multiple-choice node/),
      );

      const unknown = structuredClone(base);
      unknown.tree.variantChoices = base.tree.variantChoices.map((c: Json) => (c.node === PATH_SEEKER ? { node: PATH_SEEKER, option: 38004 } : c));
      expect((await checkOf(plan, unknown)).defects).toContainEqual(
        expect.stringMatching(new RegExp(`^stage 5: node ${PATH_SEEKER} \\(Path Seeker\\) has no option 38004; its options are `)),
      );
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-364: a single connected loop touching two exits of one start (the Mercenary\'s 59779 - 97 - 59915) passes tree-shape',
    async () => {
      // The shortest loop on the pinned tree: two exits of the Duelist/Mercenary start joined by one node.
      const start = classStart('Mercenary');
      expect(mainLinks(start)).toEqual(expect.arrayContaining([59779, 59915]));
      expect([...links.get(97)!]).toEqual(expect.arrayContaining([59779, 59915]));
      expect([...links.get(97)!]).not.toContain(start);
      const base = fixturePlan();
      const plan = { ...base, roll: { ...base.roll, className: 'Mercenary', ascendancy: 'Tactician' } };
      const stage = structuredClone(stageOf(plan, '2'));
      stage.tree = { ...stage.tree, nodes: [59779, 97, 59915], ascendancyNodes: [], attributeChoices: [] };
      const trees = await treesOf(plan, stage);
      expect(trees.main).toEqual([{ nodes: [97, 59779, 59915], exits: [59779, 59915] }]);
      const { isError, record } = await measure(onlyStage(plan, stage));
      expect(isError).toBe(false);
      expect(v1Of(record!, '2', 'tree-shape')).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-P65: a Sorceress tree with Path of the Warrior chosen gives tree-shape (alternate-start); the compile refuses it, since PoB prunes the tree',
    async () => {
      const plan = fixturePlan();
      const stage = classAndSorceress(plan);
      stage.tree.variantChoices = stage.tree.variantChoices.map((c: Json) =>
        c.node === PATH_SEEKER ? { node: PATH_SEEKER, option: PATH_OF_THE_WARRIOR } : c);
      const sorceressTree = components(stage.tree.nodes).find((c) => c.includes(4739))!;

      const refused = await measure(onlyStage(plan, stage));
      expect(refused.isError).toBe(true);
      expect(refused.text).toMatch(/nothing was compiled/);
      for (const n of sorceressTree) expect(refused.text).toMatch(new RegExp(`^stage 5: node ${n} \\(.*\\) is not connected to its start`, 'm'));

      const findings: Finding[] = [];
      checkTreeShape(await treesOf(plan, stage), findings);
      expect(findings.map((x) => x.data)).toEqual([
        {
          stage: '5',
          rule: 'alternate-start',
          start: SORCERESS_START,
          startName: 'Sorceress',
          grantedBy: PATH_SEEKER,
          trees: [{ exits: [4739], nodes: sorceressTree }],
        },
      ]);
      expect(findings[0].message).toContain(`stage 5: a tree leaves the Sorceress start (${SORCERESS_START}) by 4739`);
      expect(findings[0].message).toContain(`only while node ${PATH_SEEKER} is allocated with Path of the Sorceress (${PATH_OF_THE_SORCERESS}) chosen`);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-P65: an ascendancy node cut off from 1583 gives tree-shape (ascendancy); the compile refuses it, since PoB prunes the node',
    async () => {
      const plan = fixturePlan();
      const stage = classAndSorceress(plan);
      // 49503 joins Brew Concoction (57141, Explosive Concoction chosen) to the Pathfinder start.
      expect([...links.get(49503)!]).toEqual(expect.arrayContaining([PATHFINDER_START, 57141]));
      stage.tree.ascendancyNodes = stage.tree.ascendancyNodes.filter((n: number) => n !== 49503);
      const cut = [57141];

      const refused = await measure(onlyStage(plan, stage));
      expect(refused.isError).toBe(true);
      for (const n of cut) expect(refused.text).toMatch(new RegExp(`^stage 5: node ${n} \\(.*\\) is not connected to its start`, 'm'));

      const findings: Finding[] = [];
      checkTreeShape(await treesOf(plan, stage), findings);
      const own = sorted([PATHFINDER_START, ...stage.tree.ascendancyNodes.filter((n: number) => !cut.includes(n))]);
      expect(findings.map((x) => x.data)).toEqual([
        { stage: '5', rule: 'ascendancy', start: PATHFINDER_START, startName: 'Pathfinder', trees: [{ nodes: own }, { nodes: cut }] },
      ]);
      expect(findings[0].message).toContain(`stage 5: the Pathfinder nodes form 2 trees`);
      expect(findings[0].message).toContain(`cut off: (1 node: 57141)`);
    },
    ENGINE_TIMEOUT,
  );
});

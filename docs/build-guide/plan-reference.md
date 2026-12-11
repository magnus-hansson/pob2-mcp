# Build plan reference (`plan.json`, schema version 11)

A build plan is the JSON file an agent writes into a guide run folder as `plan.json`. `compile_plan`
turns it into one PoB2 build with a loadout per stage, and `guide_run`'s validate mode checks it without
compiling (C-31, C-41, C-50). This page is the agents' reference for the plan: every field, its rules,
how errors are reported, and a worked example.

The schema itself is `planSchema` in `src/plan/schema.ts` (zod). `tests/static/planReference.test.ts`
keeps the field table below equal to it, and `tests/unit/planSchema.test.ts` keeps the worked example
equal to `tests/fixtures/plans/two-stage/plan.json` and valid.

## Validation and error paths

A plan is validated in full before any engine work. If anything is wrong, nothing is compiled, and every
error is reported as one line `<path>: <message>` (FR-P1, D-163).

- **Paths** follow zod's issue path, with `.` between keys and `[n]` for array indices, counted from 0:
  `stages[1].config.scenario[0].source`. The root is `$`, and so is a file that isn't valid JSON.
- **Objects are strict.** A key the schema doesn't define is an error at the path of the object that
  holds it (`$` for a top-level key).
- **Version first.** A new plan declares `schemaVersion: 11`. Versions `1`, `2`, `3`, `4`, `5`, `6`, `7`, `8`, `9`, `10`
  and `11` are accepted. Any other value, or none, gives exactly one error, at `schemaVersion`, listing the accepted
  versions `[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]`; nothing else is checked.
- **Older versions** (D-320, D-332). A plan of version 1 to 10 still validates and compiles, with its
  version's shape: it takes the defaults of what later versions added, and each use of an addition errs at
  its own path, naming the version that added it. Version 2 added:
  - the `entering-maps` variant (`stages[].variant`, D-281); a version-1 plan has no entering-maps stage;
  - a group's `count` and `countReason` (`stages[].skills.groups[]`, D-293); in a version-1 plan every group
    counts as 1, and the keys are errors;
  - `config.customMods` (D-293); a version-1 plan has none, though it may list PoB's `customMods` option as
    an `earned` or `scenario` entry, which the compile record marks like custom modifiers.

  Version 3 added (D-351, D-358):
  - a claim's `kind` (`stages[].claims[].kind`); an earlier plan's claims have none;
  - `items.anoint` (`stages[].items.anoint`); an earlier plan has no anoint.

  Version 4 added (D-377):
  - a group's minion skill, `minionSkill` and `minionStatSet` (`stages[].skills.groups[]`); in an earlier
    plan a minion uses its first skill, and the keys are errors.

  Version 5 added (D-402):
  - a stage's tamed beast, `companion` (`stages[].companion`); an earlier plan has none, and the key is an error.

  Version 6 added (D-418):
  - a stage's tree needs, `tree.needs` (`stages[].tree.needs`); an earlier plan has none, and the key is an error;
  - (M-22, D-426) a group's weapon set, `weaponSet` (`stages[].skills.groups[]`); in an earlier plan every group is
    active on both weapon sets, and the key is an error.

  Version 7 added (amendment 11; see builds a player would run below):
  - `skills.cull` (D-437), `skills.engagement` (D-441) and `skills.boss` (D-447) (`stages[].skills`);
  - `tree.scales` (D-438) and `items.bootsException` (D-440);
  - V1's `movement-tier`, which checks a schema-7 plan's boots only.
  In an earlier plan each key is an error at its own path; its record still gains the new measures.

  Version 8 (amendment 12; see defence that holds and one tree per loadout below):
  - added `stages[].defence` (D-451), the stage's defence plan; in an earlier plan the key is an error;
  - removed `stages[].respec` (D-452): each loadout's tree is its own, so a respec errs at `stages[n].respec` with "a
    schema-8 plan has no respec: each loadout's tree is its own (D-452)". A plan of version 7 or earlier keeps it, and
    V1's `tree-continuity` with it;
  - V1's `curse-level-cap` (D-455) and `custom-defence` (D-451), which check a schema-8 plan only, and the record's
    `treeChange` on its stages (see tree tracks).
  A schema-7 plan compiles as before: its findings and its record are those of a schema-7 compile.

  Version 9 (amendment 13; see the tree search's figures and the finishing touches below):
  - added a pinned weapon, a Swap weapon slot's `sameAs` (`stages[].items.slots[]`, D-464), a skill gem's `corrupt`
    (`stages[].skills.groups[].gems[]`, D-471), and D1-tree's `tree.start`, `tree.end` and `tree.search`
    (`stages[].tree`, D-467, D-468); in an earlier plan each key is an error at its own path;
  - made each custom modifier's `reason` required and one line (D-469): the compiler writes it as the comment line
    `# <reason>` before its line. A schema-8 or older plan's custom modifier box is unchanged, its reasons optional.
  A schema-8 plan compiles as before. Split Personality's start (D-463) and V1's `corruption` apply on any schema.

  Version 10 (amendment 14; see items as specs, the one-item swap and the tree search's repairs below):
  - added a price entry's `listing` and `spec` (`prices[]`, D-484, D-483), `tree.exclude` (D-490),
    `tree.search.targets` and `tree.search.userMoves` (D-490), the rebuild outcome `none: <the tool's reason>` (D-490),
    `tree.end.endAfter` (D-481), the plan's `itemSwaps` (D-481), and a tree jewel in an ascendancy jewel socket
    (`stages[].items.treeJewels[]`, D-492); in an earlier plan each is an error at its own path, naming version 10.
  A schema-9 plan compiles as before. Every counted group's `groupCount` (D-493), V1's `affix-cap`, `sockets` and
  `ascendancy-jewel` (D-485, D-492) and the record's `clearSpeed.chains` and `projectiles` (D-491) apply on any schema, so
  an older plan may get findings it didn't.

  Version 11 (amendment 16; see a granted skill's quality and support slots below):
  - adds no field yet (amendment 16's second milestone adds the fields a plan read from a PoB file carries);
  - `compile_check` refuses a quality above 0 on a gem for a skill the stage's items or allocated passives grant
    (D-512), naming the stage, the group and the skill;
  - the compile writes a wand's, staff's or sceptre's quality on the plan's copy of the skill it grants (D-512).
  A schema-10 plan compiles as before, its gems' qualities unchecked and kept. PoB's own granted group of a wand's,
  staff's or sceptre's skill gets the item's quality on any schema (PG-114, corrected in the bridge).
- **Cross-references** (one field's rule depending on another's value) are checked once each field has
  the right type, each with its own path: a repeated stage id errs at the later stage's `id`, a weapon-set
  node outside the tree at `tree.weaponSetNodes.set1[n]`, a bad ledger formula at `ledger[n].formula`.
- **Unions.** Where a field takes several types (a claim's `source`, a config `value`), the errors are
  those of the type the value has: a source tag object missing `accessed` errs at `source.accessed`.
- **Reference data.** Two checks need the committed C1/E1 data files under `data/`: that each `progress`
  is a C1 progress key, and that each `data:<file>#<key>` claim names a loaded fact (D-214, D-232). They
  run where the server loads that data (`src/plan/referenceData.ts`, C-35), with errors at
  `stages[n].progress` and `stages[n].claims[m].source`, reported together with the schema's errors. The same
  data gives `data/monsters/monster-mods.md` for a companion's modifiers (D-402), read only for a plan that names a
  companion: an id the table lacks, or a row that says a tamed beast doesn't keep it, errs at
  `stages[n].companion.mods[m]`, and an option a kept `condition` modifier writes errs where the stage lists it too
  (`stages[n].config.earned[m].option`).

Some rules are checked at compile time, against PoB, rather than by the schema: gem names, item text,
node ids and tree connectivity, config option names and values, the main skill's index, that PoB parses
each custom modifier line whole and, on schema 9, no reason's comment line whole (D-469), an anoint's notable (it has a three-emotion recipe, the stage's tree
doesn't allocate it, and the stage has an amulet), a group's minion skill (its group holds one summon
whose minion can use it, and its stat set exists; C-41 step 5, D-358, D-377), a companion's species and its
Tame Beast gem (D-402), each boss rotation entry's active skill and stat set (D-447, errors at
`stages[n].skills.boss.entries[k]`), and, on schema 11, no quality on a granted skill's gem (D-512, errors at
`stage <id>: skills.groups[g].gems[k]`). A missing `countReason`, or a custom-modifier `reason` on a plan before schema 9,
isn't a schema error either: the compile's validity check (V1) reports it as `missing-reason` (D-322), and so is a tree
need with no `claim`, or one naming no claim of its stage (D-418). On schema 9 a custom modifier's `reason` is required
(an error at `stages[n].config.customMods[k].reason`, D-469).

## Terms

### Source tags (C-30)

Every claim carries a **source tag**, `{kind, ref, accessed?, patch?, confidence?}` (D-105). The tag's
rules depend on its `kind`:

| `kind` | `ref` | Also required |
|---|---|---|
| `pob-computed` | A compile-record field: `<stageId>.<Field>` (a main output, e.g. `1.Life`) or `<stageId>.g<group>s<skill>p<statSet>.<Field>` (a per-skill breakdown field, C-45). A minion's numbers are ordinary fields named `Minion<Field>`: `b.g1s1p1.MinionTotalDPS` (D-376) | — |
| `pob-data` | A pinned PoB file and line (`Data/QuestRewards.lua:7`) or a lookup-tool result | — |
| `external` | An `http` or `https` URL | `accessed` (`YYYY-MM-DD`) and `confidence` |
| `judgment` | The reasoning, in a few words | `confidence` |
| `external-unavailable` | Exactly `external source unavailable (offline run)`, for a claim that would need an external source in an offline run (D-201) | `confidence` |

`confidence` is `H`, `M` or `L`, the grounding's scale. `patch` names the game patch the source describes
(`0.5.5`). The schema accepts `external-unavailable` in any plan; the claim verifier (V4) accepts it only
in an offline run.

### Citations

Instead of a tag, a claim's `source` may be a citation string:

- `ledger:<id>` cites a `ledger[]` entry (C-33), whose inputs carry their own tags. The id must exist.
- `price:<id>` cites a `prices[]` entry, with its date, league and query (D-237). The id must exist.
- `data:<file>#<key>` cites a C1/E1 fact, `<file>` relative to `data/`
  (`data:campaign/limits.json#passive-points.max`). The fact carries its own citation (D-232). As in a
  scenario `source.key`, `<key>` may end in `[<member>]` to cite one member of the fact's value: a key of
  an object (`data:enemies/map-monsters.json#life.by-level[79]`) or a 0-based index of a list.

### "On" (A-P5)

A config value is **on** when it is `true`, a non-zero number, or a string (a list value). An earned
config entry that is on must name its `producer` and state its `uptime`; one that is off needs neither.
The schema can't see an option's list, so it counts every string value as on.

### Progress keys (D-214)

`progress` names the campaign point a stage has reached: `start`, `endgame`, or `q.<key>` for a
quest-reward row of PoB's `Data/QuestRewards.lua`. `<key>` is the row's `Description`, `Area` and `Info`
joined with spaces and lowercased, with every run of characters outside `a-z0-9` replaced by one `-` and
none leading or trailing (A-P13). Act 1's Clearfell row, Beira, gives `q.act-1-clearfell-beira`. The
progress points run in that order: `start`, the quest rows in file order, then `endgame` (A-P10).

### Ledger formulas (C-33)

A ledger formula is arithmetic over numbers and named references, evaluated from the compile record on
every compile, with no `eval` (D-170):

```
expr    := term (('+' | '-' | '−') term)*
term    := unary (('*' | '/' | '×' | '÷') unary)*
unary   := ('-' | '−' | '+') unary | primary
primary := NUMBER | REF | '(' expr ')'
WORD    := a maximal run of [A-Za-z0-9_.]; whitespace separates tokens and is otherwise ignored
NUMBER  := a WORD matching ^\d+(\.\d+)?([eE]\d+)?$
REF     := a WORD matching ^[A-Za-z0-9_]+(\.[A-Za-z_][A-Za-z0-9_]*)+$ or ^[A-Za-z_][A-Za-z0-9_]*$
```

A WORD that is neither a NUMBER nor a REF is a syntax error. So `12`, `2.5` and `2.5e3` are numbers,
but `.5`, `1e-3` and `1E+3` are syntax errors (write `0.5`, `0.001` and `1e3`). A REF takes one of three
forms:

- `x`, one segment: an input of this entry;
- `1.Life`, `<stageId>.<Field>`: a stage's main output;
- `2.g1s1p1.TotalDPS`, `<stageId>.g<group>s<skill>p<statSet>.<Field>`: a per-skill breakdown field (C-45).
  A minion's figure is an ordinary field of the same forms: `b.MinionTotalDPS`, `b.g1s1p1.MinionTotalDPS`
  (D-376).
- `n.boss.g1s1p2`, `<stageId>.boss.g<group>s<skill>p<statSet>`: that boss rotation entry's figure against a Pinnacle
  boss (D-447), from the stage's `measures.bossGroups`; `.ignite`, `.bleed`, `.poison` or `.usesPerSecond` after it reads
  that field of the entry (`n.boss.g1s1p1.ignite`); `n.boss.measured`, `<stageId>.boss.measured`, is PoB alone, the
  stage's `measures.damage.boss`. A stage without them, an entry its rotation lacks, or a null value is an
  `unknown-output` at compile time. A design's hand estimate `boss_<stage>` starts from these.

Validation fails on a syntax error (an unexpected token, a missing `)`, an empty formula), an unknown
input, or a reference to a stage the plan doesn't have, each with its 0-based column. At compile time, a reference to an output the record doesn't hold, a
stage the compile didn't include, a division by zero or a non-finite result sets that entry's value to
null with the error in the record; the compile still succeeds. Values are unrounded doubles.

### Tree tracks (D-144, D-282, D-452)

A stage's predecessor is the previous stage on its track:

- **The campaign track:** the stages without `variant`, in plan order.
- **The endgame ladder:** the stages with `variant`, one track by rung: `entering-maps` (`m`) continues from
  the last campaign stage in the plan (the campaign's end, wherever the plan lists `m`), `budget` (`b`) from
  `m`, and `non-budget` (`n`) from `b`. The rung order holds even if the plan lists the rungs in another
  order; within a rung, stages follow plan order. A rung the plan doesn't have is skipped, so without `m`,
  `b` continues from the last campaign stage. In a plan with no campaign stage, the first rung continues from
  none.
- **Temporary stages** (D-453): a stage whose id starts `tmp`, then letters and digits like every id (`tmpb1`), is a
  design step's measuring copy, removed when the step ends. It is no stage's predecessor, so a `tmpb1` copying `b`
  leaves `n` continuing from `b`; its own predecessor is found as any stage's is.

**One tree per loadout** (D-452, schema version 8). Players respec freely, so each loadout's tree is the best one for it;
the only constraint across stages is one start node. A schema-8 stage has no `respec` (an error at `stages[n].respec`),
and V1 doesn't check tree continuity. The compile record gives each stage with a predecessor its tree change,
`stages.<id>.treeChange {from, refunded, added}`: `from` the predecessor's id, `refunded` how many nodes it holds that
this stage doesn't, `added` the reverse, regular and ascendancy nodes alike. The guide's respec line gives the counts.
`tree.scales` stays: the design's shared-scaling rule reads it.

**Schema version 7 and earlier: grow, or respec with its gold cost** (D-144, D-438). Each stage's tree contains its
predecessor's, except the nodes its `respec` drops. The respec names exactly those nodes and carries the respec's gold
cost, which the guide lists. The compile's validity check (V1) reports `tree-continuity` when a stage drops a node
without a respec, or when `respec.dropped` isn't exactly the dropped set. Growing is the default: a stage names the stats
that scale it in `tree.scales`, and a stage whose scaling differs from the stage before it on its track (a new skill or
gem, a gear item, an ascendancy node, a keystone or a notable that scales differently) is a respec stage, whose
`respec` names the change and its gate in `note`, the prior nodes it no longer holds in `dropped`, and its gold cost.
On `b` and `n` the gold cost is a note, never a reason to skip a respec; on `m` and campaign stages it is weighed. Such a
plan's record has no `treeChange`.

### A tree's needs (D-418)

Schema version 6 lets a stage's tree say what it keeps whatever node power says: `tree.needs[] {nodes, stat?, claim?}`.
Node power (PoB's ranking of passives by what each adds to one stat per point) can't see sustain, area for clear, a
boss-only gain on a clear config, an attribute a gem needs, or what PoB doesn't model, so the tree step (D1-tree) keeps a
need's nodes out of every swap.

- **`nodes`** lists the nodes the need keeps, at least one, each one of the stage's `tree.nodes`: a node the stage's
  tree lacks errs at `stages[n].tree.needs[m].nodes[k]`.
- **`stat`** names the node power stat that measures the need when PoB has one, by its PoB id (`ManaRegen`,
  `TotalEHP`); none for a need PoB can't measure, such as area for clear.
- **`claim`** is the id of the stage's `reason` claim saying why the tree keeps these nodes. D1-build and D1-tree write a
  need without it, and D1-finish writes the claim and sets it. A need with no `claim`, or one naming no claim of its
  stage, is the compile's V1 finding `missing-reason` (`data.path` `tree.needs[<m>].claim`), not a schema error.
- **`buildSha1`** leaves out only `claim` (D-266): setting or changing a need's claim needs no recompile, while a change
  to its `nodes` or `stat` changes the hash, so it recompiles and re-runs the D1 gate, whose tree verdict keeps them.
- The compile reads no need: a plan with needs compiles as it would without them.

```json
"needs": [
  { "nodes": [44683, 18496], "stat": "ManaRegen", "claim": "b-mana-sustain" },
  { "nodes": [36778] }
]
```

### Count and custom modifiers (D-293)

Two kinds of estimate cover what PoB doesn't model on its own. Each carries its reason, and the compile
record marks what rests on it.

- **Count.** A socket group's `count` is how many copies of it act at once, such as several totems or
  minions each casting the skill. It is a whole number of at least 1, and 1 when absent. Above 1 the group
  needs a `countReason` saying why that many act at once; without one, V1 reports `missing-reason` on the
  stage.
  - The named source's group, `rolledGroup`, is put in PoB's Full DPS; every other group stays out of it. Every
    group with a `count` gets it as PoB's Count (`groupCount`), in every stage and in both compile modes (D-493), and
    the named source's group gets 1 when it has none. Before amendment 14 only the named source's group carried it, so
    PoB counted every other group once (node power ranked a pool group, Shield Wall ×2, at a Count of 1).
  - PoB applies a group's count in four places. It multiplies the group's damage when it adds up Full DPS (the
    named source's only). It multiplies the Spirit reservation of a skill that reserves once per copy (PoB's
    `MultipleReservation`: eight skeleton summons and Summon Spectre at the pin; Skeletal Warrior's first two copies
    reserve nothing), and of totems under Ancestral Bond, so V1's Spirit warning may fire on a counted group. It scales
    Umbral Well's per-minion buff by it. And node power's `MainDamage` reads it for any group it ranks. A skill's own
    damage figures stay those of one copy.
  - The compile record keeps PoB's figures as measured, in `outputs` and `skillOutputs`. Its counted fields,
    `countedOutputs` and `countedSkillOutputs`, apply Count to those per-copy figures by PoB's Full DPS rule:
    hits are multiplied by the count, damage over time only when it stacks, and the ailments count once.
    A minion's hits (`MinionTotalDPS`, `MinionImpaleDPS`) are multiplied by the count, and its damage over time
    (`MinionTotalDot`) and its ailments count once (D-378).
  - The raw `outputs.FullDPS` and `outputs.FullDotDPS` are PoB's Full DPS totals. They are non-zero because
    the named source's group is in Full DPS (D-337), and PoB has already multiplied them by Count, so they
    are never multiplied again.
- **Custom modifiers.** `config.customMods` lists hand-calculated effects, one PoB modifier line each, such
  as `10% more Damage`. The compiler writes them into PoB's custom modifier box after the stage's config
  options.
  - A line PoB can't parse whole would add nothing, so it fails the compile.
  - Each entry needs a `reason` saying what it stands for and how it was worked out; without one, V1
    reports `missing-reason`. On schema 9 (D-469) the reason is required (a schema error at its path) and one line, with
    no line break, and the compiler writes it into the box as the comment line `# <reason>` just before its modifier
    line. PoB adds a line only when it parses whole, so it skips the comment (its config tab shows it in red, as any
    line it doesn't apply). A comment never adds a modifier: a reason whose `# <reason>` line PoB would parse whole fails
    the compile, naming the entry (`config.customMods[k].reason`), so the reason is reworded. Write the reason as one
    plain sentence a PoB reader understands, what PoB misses and the source ("PoB doesn't apply Crimson Assault's
    aggravation; 20% more Rake damage stands in for it"), with whole numbers in the line, since PoB doesn't parse
    "33.33%". What reads the custom lines reads the modifier lines alone: the estimate mark, `custom-defence` and the
    record's `customModsWritten`; the saved file's text holds the comments. A schema-8 or older plan's box holds the
    lines alone, as before.
  - No custom line for a layer PoB models (D-451, schema version 8). A line that adds a pool or a defence first shows,
    through `check_model_coverage`, that PoB doesn't model the mechanic it stands for, and its `reason` names that result
    as `coverage: <status>` (`unparsed`, `partly parsed`, `parsed to nothing` or `possibly unread`; a `possibly unread`
    line is measured on a temporary stage too). On a schema-8 plan, V1 reports `custom-defence` for a line whose
    modifiers, as PoB's parser makes them, include a pool or defence stat and whose reason gives no `coverage:` result;
    `data.path` is the line's `reason`. The stats are an explicit list of PoB's modifier names for the player's life,
    mana, energy shield and ward, armour, evasion, deflection, block, resistances and damage taken (`DEFENCE_MODS` in
    `src/plan/checks/v1.ts`, `Life`, `EnergyShield`, `PhysicalDamageFromHitsTaken` and so on); a name of the enemy's side
    ("Hits ignore enemy Fire Resistance", "Your hits can't be evaded"), of sustain, a cost or stun is no defence, so a
    damage line never is. V1 trusts the marker's text. A companion's lines (D-402) are the compile's, not the plan's, and
    aren't checked.
  - Every figure of a stage with custom modifiers, defences included, is marked in the compile record, and
    so is every ledger value that reads one. From version 2 on, don't list `customMods` in `earned` or
    `scenario`. A version-1 plan may still list PoB's `customMods` option there, and its stage is marked the
    same way.

```json
{
  "label": "Ancestral Warrior Totem",
  "enabled": true,
  "role": "single_target",
  "gems": [{ "name": "Ancestral Warrior Totem", "level": 10, "quality": 0, "enabled": true }],
  "count": 2,
  "countReason": "two totems are up at once: the stage's tree grants +1 to maximum number of Summoned Totems"
}
```

```json
"customMods": [
  { "text": "10% more Damage", "reason": "<the effect PoB doesn't model, and how 10% was worked out from it>" }
]
```

### A minion's skill (D-377, D-378, D-380)

Schema version 4 lets a socket group choose the skill its summon's minion uses: Navira's Fracturing, the Water
Djinn's second skill, rather than its first.

- **`minionSkill`** names the minion skill as the gem lookup names it. **`minionStatSet`** (a whole number of
  at least 1, default 1) picks that skill's stat set, and is allowed only with `minionSkill`. The fields sit on
  the group, because PoB keeps the choice per summon.
- **The group holds exactly one summon**, an active skill that creates a minion. A summon's "Command" skill has
  no minion. On the main group, `main.activeSkill` is the summon, never its "Command" skill.
- **Resolved by name at every compile.** The compiler matches the name, ignoring case, against the minion's
  live skill list (its own skills in data order, then any its supports add). A plan never holds an index.
  The compile refuses, naming the stage, a group with no summon or two, a name the minion can't use (listing its
  skills), a name its list holds twice, a stat set beyond the skill's, and a main active skill that isn't the
  summon.
- **The record** keeps each group's resolved selection (`stages.<id>.minionSkills`: the minion, the skill's name,
  its index and its stat set), and the saved build carries PoB's own fields, as PoB's minion-skill dropdown sets
  them.
- **The group's figure** is its minion's `MinionTotalDPS`, at the same key `g<group>s<skill>p<statSet>`, in place
  of `TotalDPS` (which is 0 for a summon). The headline `measures.dps` is the main group's figure × its Count, and
  the clear measure reads the minion's `MinionAreaOfEffectRadiusMetres` and `MinionSpeed`.
- **The rolled skill** may be a minion skill: `rolledGroup` then names it as its `minionSkill` (D-217).
- **A skill a passive grants** (its line reads `Grants Skill: <name>`) is checked by V1, because PoB measures it
  either way: a group whose skill gem a passive grants ("Navira, the Last Mirage", node 32705) or whose
  `minionSkill` one grants (Navira's Fracturing, node 10561) on a stage that allocates none of those passives is
  the finding `not-granted` (D-380).

```json
{
  "label": "Navira",
  "enabled": true,
  "role": "single_target",
  "gems": [{ "name": "Navira, the Last Mirage", "level": 20, "quality": 0, "enabled": true }],
  "minionSkill": "Navira's Fracturing"
}
```

### A tamed beast (D-402)

Schema version 5 lets a stage name its tamed beast: `companion {species, mods}`. The Tame Beast gem captures a rare
beast and then summons it as a companion, which keeps up to four of its rare monster modifiers. PoB measures the
beast's damage, defences and Spirit cost from its species; it has no rare monster modifiers (PG-56), so the compile
writes each kept modifier as its row in `data/monsters/monster-mods.md` says.

- **The Tame Beast gem.** The stage holds exactly one gem named `Tame Beast`, as the gem lookup names it, enabled and
  in an enabled group; any group and role will do, and it may be the main group. The compile turns it into PoB's
  companion gem, which summons the beast, as the game turns the gem once it captures one. The record and the saved
  build name it as PoB does, `Companion: <beast>`. Without `companion`, a Tame Beast gem stays the uncaptured gem
  and summons nothing, as before version 5.
- **`species`** names the beast as PoB's beast library does ("Manage Beasts…": the monsters of `Data/Spectres.lua`
  in category `Beast`), ignoring case, such as `Diretusk Boar`, or by its monster id
  (`Metadata/Monsters/GoreCharger/GoreCharger`). Several beasts share some names (two `Quill Crab`s, at different
  Spirit costs); such a name is refused with their ids, and the plan names one of them.
- **`mods`** lists the kept modifiers by their ids in the table, at most four ("Tamed Beast retains up to four
  monster modifiers when summoned"), each once. Each is applied by its row's model:
  - `stats`: its lines join the stage's custom modifiers after the plan's own, each with a reason marking it an
    estimate, so the record marks every figure of the stage, as for any custom modifier. A line on the beast itself
    (its row's reach is `the beast`) is written `Companions have <line>`, which PoB gives companion skills only, or in
    PoB's wording for a companion where it can't parse that (`Companions have 4 additional Projectiles` for "Skills
    fire 4 additional Projectiles"); a line that reaches its allies is written as is for the player and as
    `Minions have <line>` for the minions. A line PoB can't parse whole would add nothing, so the compile leaves it
    out, and the record says so.
  - `condition`: the config option its row's `Config` names is written as earned state, on, produced by the Tame
    Beast gem. The stage doesn't list that option itself (an error at the listing).
  - `none`: nothing; PoB can't take it, and the record says so.
- **Spirit.** A beast reserves a percentage of the player's Spirit, its species' own (`companionReservation`), where
  most minions reserve a flat amount: each point of Spirit a build stacks raises the beast's cost too.
- **Refused by the compile,** naming the stage: a species the library lacks (with the nearest names), a name several
  beasts share, and no Tame Beast gem, two, or one that is disabled or in a disabled group. `guide_run`'s validate
  mode refuses them too.
- **PoB's companion options.** With a companion, PoB shows three options, each on by default: `companionInPresence`
  ("Is a Companion in your Presence?"), `summonCompanionEnableBuffs` and `summonCompanionEnableCurses`. The compile
  writes each one the stage doesn't list as earned state, on, produced by the Tame Beast gem, so V2 finds them listed
  (D-250). A stage lists one itself only to change it, such as `companionInPresence` off for a beast kept away.
- **Shared sets.** Stages that name different beasts, or one names none, never share a skill set.
- **The record** gives `stages.<id>.companion`: the beast PoB summons (`monster`, `monsterId`), its group,
  active skill and breakdown key, its DPS (its minion's `MinionTotalDPS` there), the player's `spirit`, the
  species' percentage (`speciesReservationPercent`), PoB's reservation for it (`reservedSpiritPercent`,
  `reservedSpirit`), and each kept modifier with how it was applied (`mods[]`: `applied` is `custom-modifiers`,
  `config` or `nothing`, with the lines written, the option set, and `how` in words).

```json
"companion": { "species": "Diretusk Boar", "mods": ["haste-aura", "trail-of-ice"] }
```

### A base's implicits (D-435)

The game gives every item its base's implicit (a spear's Spear Throw, a ring's resistance, an amulet's attribute),
but PoB reads only the lines an item's text holds, so a bare base would have none. **An item whose text has no
`Implicits:` line gets its base's implicits:** the compile writes the base's implicit lines (`Data/Bases/*.lua`'s
`implicit`) into the item as PoB's own rare list and crafting window fill a base's (`Modules/Main.lua:170-176`), a
range at PoB's default roll, its middle (0.5, `Modules/Main.lua:105`). So `Rarity: Normal` and `Ruby Ring` is a ring
with +25% to Fire Resistance, and a bare Hardwood Spear grants Spear Throw, which PoB measures in a group of its own.
The compile lists PoB's own groups after the plan's, so a plan group's number in PoB is its number in the plan and the
record, in every loadout. The saved build holds the filled item. Kept as written:

- **A text with an `Implicits:` line,** `Implicits: 0` included: write `Implicits: <n>` and its lines to give an item
  other implicits than its base's (another roll, a corrupted implicit), or none.
- **A unique** (or a relic): PoB's unique data carries its own implicits, so write a unique's text whole, its
  `Implicits:` line included, as the unique lookup gives it.
- **A base whose implicit has variants** isn't filled: at the pin, the Lament, Portent and Absent Amulets, each
  variant granting another skill (`variantList`). Which variant an item has is the item's, so the compile leaves it
  without an implicit, and V1 reports `implicit-variant`, naming the base and its variants, its `data` `{slot, base,
  variants, path}` (`path` the item's `items.slots[<k>].text`): write the variant's implicit line after an
  `Implicits:` line.

```json
{ "slot": "Weapon 1", "text": "Rarity: Normal\nHardwood Spear" }
```

### Claim kinds and the anoint (D-351, D-358)

Schema version 3 adds two fields.

- **A claim's `kind`** says why the claim is written (D-351): `hinge`, a fact whose being wrong would make
  the build fail at its rung, or `reason`, a reason that rests on a measurement. What the compile proves
  needs no claim.
- **`items.anoint`** names one notable passive the stage's amulet is anointed with, and why
  (`{notable, reason}`). It is allowed on the budget and non-budget rungs (`b`, `n`) only; on the
  entering-maps rung `m` or a campaign stage it is an error at `stages[n].items.anoint` (D-358, Q5).
  - The compiler writes it on the stage's amulet as `{enchant}Allocates <notable>`, which PoB grants with no
    path and no passive point.
  - The compile refuses it, naming the stage, when the notable has no recipe of three Distilled Emotions,
    when the stage's tree already allocates it, or when the stage has no amulet.
  - The compile record gives the notable's recipe (`stages.<id>.anoint`: the notable, its node id, the three
    emotions as the tree names them and as PoB's item names).

```json
"anoint": { "notable": "Unbending", "reason": "3% increased maximum Life, off the stage's tree path" }
```

```json
{ "id": "b-arbiter", "text": "The budget rung survives the Arbiter's slam.", "kind": "hinge", "source": { "kind": "pob-computed", "ref": "b.PhysicalMaximumHitTaken" } }
```

### Builds a player would run (D-437 to D-448, schema version 7)

Schema version 7 (amendment 11) adds five optional fields. None changes PoB's sets: stages that differ only in them share
their item and skill sets, and a plan without them compiles as a schema-6 plan does.

- **`skills.cull`** (D-437): a short text naming the culling source and the button that uses it ("Heavy Contact (56997):
  Detonate Dead's hits that Heavy Stun cull", the notable's "Hits that Heavy Stun Enemies have Culling Strike"). With it, the stage's map damage figure is multiplied by the named source's own
  `CullMultiplier` (a global cull, such as a rune's, reaches it), and the record gains `measures.cull`; without it, neither.
  A cull only another skill carries, or a skill's own incidental cull, isn't counted unless the design states it here.
- **`skills.engagement {kind, reason}`** (D-441): how close the character stands while it deals its damage, `close` (in
  or next to the pack or the boss) or `distance` (well away), with why. It picks the non-budget rung's toughness target.
  The schema keeps it optional; the run checker requires it on the non-budget rung in a run held to amendment 11's rules.
- **`skills.boss {entries, note}`** (D-447): the boss rotation, what the build presses or procs on a boss. Each entry
  `{group, activeSkill, statSet, turns?}` selects one figure as `skills.main` does (the record's key
  `g<group>s<activeSkill>p<statSet>`); a Cast on Critical group names its spell, not the meta gem. A skill's two stat sets
  are two entries when both happen in one use (a hit and its explosion); `turns: true` marks an entry that takes turns
  with another (a filler between cooldowns, a charge builder and its finisher). `note` says how the fight goes. Without
  `skills.boss`, the rotation is the named source alone. Totems and other copies acting at once go in the group's
  `count`, never here. An entry's group must be one of the stage's groups (an error at
  `stages[n].skills.boss.entries[k]`, as for `rolledGroup`); the compile checks its active skill and stat set against
  PoB, with errors at the same path, and nothing is compiled.
- **`tree.scales`** (D-438): one short line naming the stats that scale the stage ("crit damage, ailment magnitude,
  physical spell levels"). On schema 7, a stage whose scaling differs from the one before it is a respec stage; on
  schema 8 each loadout's tree is its own (see tree tracks).
- **`items.bootsException {kind, reason}`** (D-440): why the stage's boots may carry less movement speed than their tier:
  `travel` (the build moves with its travel skill; `reason` names the affix the boots slot gains) or `unique` (the unique
  boots are required for another of the build's mechanics; `reason` says what they give and why it's worth the speed).

```json
"skills": {
  "groups": [ … ],
  "main": { "group": 1, "activeSkill": 2, "statSet": 1 },
  "rolledGroup": 1,
  "cull": "Heavy Contact (56997): Detonate Dead's hits that Heavy Stun cull",
  "engagement": { "kind": "close", "reason": "Reap and the corpse blasts need the pack next to you" },
  "boss": {
    "entries": [{ "group": 1, "activeSkill": 2, "statSet": 1 }, { "group": 2, "activeSkill": 1, "statSet": 1, "turns": true }],
    "note": "Reap between Detonate Dead's triggers; Reap takes turns with the cast"
  }
}
```

**The damage figure and the boss measure** (D-437, D-447). A group's damage figure is its `TotalDPS` × Count, its
`TotalDot` × Count only when its damage over time stacks, and its `IgniteDPS`, `BleedDPS` and `PoisonDPS` once (the
record's Count rule); a minion's is its `MinionTotalDPS` × Count. Each endgame variant stage is measured under its own
config (map monsters) and again with only `enemyIsBoss` set to `Pinnacle`, the plan's earned conditions and every other
option as listed (amendment 12 adds the passes of the toughness reading and the resisting figure, below); the config is
put back after each, so the saved build is the plan's. Each group is read on its
own weapon set: a group with `weaponSet: 2` from set 2's measure. The record's `stages.<id>.measures` gain:

- **`damage {map, boss}`** (variant stages): `map` the named source's damage figure against map monsters, times its
  `CullMultiplier` when the stage states `skills.cull`; `boss` PoB alone against a Pinnacle boss: the boss rotation's
  untriggered entries summed, with an ailment that doesn't stack counted once, at its largest entry (as PoB's Full DPS
  keeps the largest). A triggered entry is listed but not summed, since PoB rates it at its hand-cast speed; when no
  entry can be summed, `boss` is the named source's figure at its hand-cast speed. `measures.dps` stays as before.
- **`bossGroups[]`** (variant stages): each rotation entry against a Pinnacle boss, `{group, activeSkill, statSet,
  figure, usesPerSecond, triggered, triggeredBy, turns, ignite, bleed, poison}`: `figure` its damage figure,
  `usesPerSecond` its `Speed` (a minion's `MinionSpeed`), `triggered` PoB's own trigger test (`isTriggered`,
  `Modules/CalcTriggers.lua:40-41`: a triggered skill type or flag, an inbuilt trigger, an item's trigger) and
  `triggeredBy` the meta gem that triggers it (null for an inbuilt or item trigger), `turns` the plan's, and `ignite`,
  `bleed` and `poison` its ailment figures when PoB doesn't let that ailment stack (no `<Ailment>CanStack`; each stacks to
  1 by default), else 0. A spell a totem casts isn't triggered. A minion's ailments (`MinionIgniteDPS` and so on) are
  listed and take no part in the sum, since its figure holds none.
- **`cull {map, boss}`** (with `skills.cull`): the named source's `CullPercent`, 0 to 100, under each.
- **`trigger {by, usesPerSecond}`** (every measured stage, card skeletons included): when the named source's group holds
  a gem of PoB's skill types `Meta` and `Triggers` (Cast on Critical and its kind), its name and the named source's
  `Speed` as PoB rates it, its hand-cast speed: PoB doesn't model Energy.
- **`sourceTypes`** (every measured stage): the named source's PoB skill types, by name, its supports' added types
  included (`Spell`, `Melee`, `Totem`), from which the design's default engagement is read.

Every measured skill's `fields` also hold PoB's `CastRate` and `Cooldown` where PoB sets them, and `CullPercent` and
`CullMultiplier`. A cooldown skill's `Speed` is capped by its cooldown and its `Time` is `1 / Speed` after the cap, so
neither is a use's time: `CastRate` is a spell's rate before the cap.

```json
"damage": { "map": 2717385, "boss": 222149 },
"cull": { "map": 91, "boss": 13 },
"trigger": { "by": "Cast on Critical", "usesPerSecond": 1.46 },
"sourceTypes": ["Area", "Spell", "Triggerable", "Triggered"],
"bossGroups": [
  { "group": 1, "activeSkill": 2, "statSet": 1, "figure": 222149, "usesPerSecond": 1.46, "triggered": true,
    "triggeredBy": "Cast on Critical", "turns": false, "ignite": 41000, "bleed": 0, "poison": 0 }
]
```

**V1's boots check** (D-440). On a schema-7 plan, a stage's boots carry at least their tier of movement speed, as PoB
parses the item: 30% on `entering-maps`, 35% on `budget` and `non-budget`, and on a campaign stage the highest tier its
area level allows (C1's `<progress>.area-level` against the game data's tiers: 10% at item level 1, 15% at 16, 20% at
33, 25% at 46, 30% at 65, 35% at 82). A corruption's extra is never required. Boots under the tier are the V1 finding
`movement-tier`, its `data` `{slot, name, movementSpeed, tier, exception?, path}`, unless `items.bootsException` holds
(`travel` with a travel skill in the stage, `clearSpeed.travel`; `unique` with unique boots): then they are a V1 note
`boots-exception`, information only, and V1 passes. A stage without boots and a card skeleton are skipped, and a plan
before schema 7 isn't checked, so an old build's boots don't fail a recompile.

### Defence that holds and one tree per loadout (D-451 to D-455, schema version 8)

Schema version 8 (amendment 12) adds `stages[].defence`, refuses `stages[].respec` (see tree tracks) and names temporary
stages (see tree tracks).

- **`stages[].defence {base, chance, mitigation, pool, physicalHit}`** (D-451): the stage's defence plan, picked before
  it is tuned. `base` is the bases' attribute family, one of `armour`, `evasion`, `energy shield`, `armour/evasion`,
  `armour/energy shield` and `evasion/energy shield`; it follows the class's attributes, and a family off them costs
  attribute lines and tree points. `chance` names the chance layers (evade, deflect, block), `mitigation` the mitigation
  (armour, resistances, damage taken), `pool` the pool (life, energy shield, mana under damage taken from mana first), and
  `physicalHit` what holds the Arbiter's physical hit. Each is a short text, names only; write `none` for a role the
  build leaves empty. D1-build writes it on `n` beside `skills.engagement`; the schema keeps it optional, and the run
  checker requires it on `n` of a schema-8 plan in a run held to amendment 12's rules. It doesn't change PoB's sets.
- **V1's curse cap** (D-455). A curse stops at a monster level its gem level sets
  (`skill_curses_cannot_apply_to_targets_above_level`: Despair's is 72 at gem level 14, 76 at 16, 78 at 17 and none from
  18), as do Frost Bomb's exposure and Thunderstorm's Wet, and PoB never reads the cap (PG-86). The compile reads each
  gem's cap at the level PoB calculates it at, its gear's and passives' +levels included. On a schema-8 plan, an enabled
  gem whose cap is above 0 and below the stage's area level is the V1 finding `curse-level-cap`, naming the gem, its
  level, the debuff (`curse`, `exposure` or `Wet`), the cap and the area level: the rung's (69 for `m`, 79 for `b`, 82
  for `n`), a campaign stage's C1 `<progress>.area-level`. A card skeleton is skipped. Its `data` is `{gem, group,
  index, level, socketedLevel, of, cap, areaLevel, path}`, `path` the gem's `level`. In practice it guards planned low
  gem levels on `m` and in the campaign.

```json
"defence": {
  "base": "evasion",
  "chance": "evasion, deflection from the tree",
  "mitigation": "capped elemental resistances",
  "pool": "life",
  "physicalHit": "a life pool line on the helmet and the body"
}
```

### The tree search's figures and the finishing touches (D-463 to D-471, schema version 9)

Schema version 9 (amendment 13) adds three plan fields and the comment lines (see custom modifiers above); Split
Personality's start and V1's `corruption` hold on any schema.

- **Split Personality's start** (D-463, any schema). Split Personality, a Ruby limited to 1 that drops corrupted, has one
  variant per start ("Can Allocate Passive Skills from the Warrior's starting point"; Mercenary, Ranger, Shadow,
  Sorceress, Templar or Warrior). Write it as a tree jewel with its variant lines and the `Selected Variant` line PoB
  writes (`Selected Variant: 6` for the Warrior's). In a socket the stage's tree reaches from the class start (or the
  ascendancy's), the jewel opens the start its variant names: the stage may grow one tree from it, listed in
  `tree.nodes` like any node (the start itself isn't listed). The compile is stricter than PoB, which also accepts a
  socket reached only through the start the jewel opens: such a tree is refused, as is the tree without the jewel. V1's
  `tree-shape` counts the jewel's start like any open start, one tree at most (`one-tree-per-start`), and reports
  `alternate-class-start` when the variant names the class's own start, or one an allocated ascendancy node already
  opens (Path of the Warrior, 57253): the jewel adds nothing.
- **A pinned weapon** (D-464): a Swap weapon slot's entry may be `{"slot": "Weapon 2 Swap", "sameAs": "Weapon 2"}` (or
  `Weapon 1 Swap` naming `Weapon 1`) in place of its `text`: the item the set-1 slot holds sits in both weapon sets, as
  the game lets the player pin it. The compile puts that one item in both slots, so the saved file holds it once, and
  set 2 is measured with it. Only a Swap slot naming its own set-1 slot shares, and the named slot must hold text: any
  other pair, or a named slot the stage leaves empty, errs at the `sameAs`. A shared Swap slot fills its weapon set
  (`useSecondWeaponSet`, V1's `empty-weapon-set`), and it is priced once, with its set-1 slot.
- **A gem's corruption** (D-471): a skill gem written at its level with `"corrupt": "plus_one_level"` is corrupted to +1
  level: the compile sets PoB's corruption state, so PoB calculates it one level higher (a level-20 gem at 21, the
  record's `GemLevel` on the main skill). V1's `gem-availability` reads the written level, so a level-20 gem passes. The
  corruption belongs on the budget and non-budget rungs, on skill gems: V1 reports `corruption` for a `corrupt` gem on
  `m`, a campaign stage or a card skeleton, or a support gem (`data {gem, group, index, rule, path}`, `rule` `rung` or
  `support`), and PoB doesn't corrupt a support gem.
- **`tree.start` and `tree.end`** (D-467, D-468): D1-tree's figures at the start of its search and on its finished tree,
  before D1-finish: `{ehp, lowestMaxHit: {type, value}, life, boss, bossEntries: [{group, label, figure}]}`, the stage's
  `TotalEHP`, its lowest max hit with its type (`physical`, `fire`, `cold`, `lightning` or `chaos`, the record's
  `measures.toughness.lowestMaxHit`), Life, the boss figure (the ledger's `boss_<stage>` when the plan has one, else
  `measures.damage.boss`; null on a rung with none) and each boss-rotation entry's figure.
- **`tree.search`** (D-467, D-468): what D1-tree's search did on the rung: `{swaps, lastGain, capHit, rebuild, removed,
  bossFall}`, the swaps tried (undone ones included), the last swap's gain in percent (null for none), whether the cap
  of 30 was hit, the rebuild's outcome (`taken`, `none` or `undone: <why>`), the passives the rebuild removed whose lines
  serve another skill (`[{names, skill}]`), and the designer's reason when the boss figure or an entry fell from start to
  end (null when none fell).
- No compile reads `tree.start`, `tree.end` or `tree.search`: they change no figure and no set.

```json
"items": {
  "slots": [
    { "slot": "Weapon 1", "text": "Rarity: Normal\nWooden Club" },
    { "slot": "Weapon 2", "text": "Rarity: Magic\nHale Splintered Tower Shield\n+40 to maximum Life" },
    { "slot": "Weapon 1 Swap", "text": "Rarity: Normal\nSlim Mace" },
    { "slot": "Weapon 2 Swap", "sameAs": "Weapon 2" }
  ],
  …
}
```

```json
"tree": {
  …,
  "start": { "ehp": 21000, "lowestMaxHit": { "type": "physical", "value": 4100 }, "life": 3138, "boss": 380000,
             "bossEntries": [{ "group": 1, "label": "Boneshatter", "figure": 300000 }] },
  "end": { "ehp": 21400, "lowestMaxHit": { "type": "physical", "value": 4150 }, "life": 2943, "boss": 405000,
           "bossEntries": [{ "group": 1, "label": "Boneshatter", "figure": 325000 }] },
  "search": { "swaps": 12, "lastGain": 1.4, "capHit": false, "rebuild": "taken",
              "removed": [{ "names": ["Herald Damage"], "skill": "Herald of Blood" }], "bossFall": null }
}
```

### Items as specs, the one-item swap and the tree search's repairs (D-481 to D-493, schema version 10)

Schema version 10 (amendment 14) adds seven plan fields; Count on every counted group, V1's three item checks and the
clear measure's chains and projectiles hold on any schema.

- **A price's listing** (D-484): `prices[].listing {corrupted, sockets, count, position}`, the listing the price was
  read from: whether it is corrupted, its rune sockets, the search's total and the price's place in it (from 1: the
  depth price, the 5th cheapest of at least 10, is `"position": 5`). The position is at most the count (error at
  `position`). The priced copy matches the compiled one (the run checker holds that).
- **A rare's spec** (D-483): on a `b` or `n` rare or rare jewel, `prices[].spec {base, weights, ranking, mustHaves,
  leftOut, searches}`: the base; the weights that ranked its affixes (`[{stat, weight, why?}]`, PoB's stat ids as
  `find_upgrades` takes them, each weight 0.01 to 1, `why` on a weight other than `FullDPS` and `TotalEHP`); PoB's
  ranking, its top 4 the base can roll (`[{affix, gain, weight}]`, the gain at the middle roll and the weight per point),
  or null when the loop couldn't rank; the must-haves at their tiers (`[{affix, tradeId, tier, min, zeroScored?, why?}]`,
  tier 1 the best a base can roll, `min` the tier's lowest roll, `zeroScored: true` on one PoB scores at zero, `why` on
  one outside PoB's top 4); PoB's top 4 left out, each with why (`[{affix, why}]`); and the trade searches the loop made.
  The `why` and `leftOut` rules are the run checker's, not the schema's.
- **Not build content**: `buildSha1` leaves out a price's `listing` and `spec`, as it does its `note` (D-386): a re-price
  that changes only them needs no recompile.
- **`tree.exclude`** (D-490): `[{nodes, reason}]`, the rung's nodes the tree search may never add (`get_node_power`'s
  `exclude`), written by D1-build from its "out" decisions (Mind Over Matter on a build that keeps its mana) and by
  D1-tree, each entry with at least one node and its reason (an entry without one errs at its `reason`). An excluded
  node is one the stage's tree doesn't hold: a node of `tree.nodes` errs at `exclude[k].nodes[m]`.
- **`tree.search.targets`** (D-490): `{ehp, maxHit, why}`, the targets D1-tree's search used: when gear moved after
  D1-tree, per figure the lower of `tree.start` and the rung's compile. **`tree.search.userMoves`**: the user's own tree
  moves (a whole number), apart from the search's `swaps`. **`rebuild`** may read `none: <the tool's reason>`: a rebuild
  the tool calls illegal, recorded as the tool said it, with no hand edit.
- **`tree.end.endAfter: "swap"`** (D-481): the end figures were rewritten by a one-item swap's measure-only compile
  (`tree.start` stays as written).
- **`itemSwaps`** (D-481): the plan's one-item swaps, each `{stages, slot, from, to, bossBefore, bossAfter, reason}`: the
  stages it changed (each a stage of the plan, error at `stages[k]`), the slot (an item slot or `Jewel <node id>`), the
  item before and after (a unique by name, a rare by its base and affixes), each stage's boss figure before and after
  (keyed by the swap's own stages, error at the key otherwise) and why; a boss figure that fell is explained there.
- **An ascendancy jewel socket** (D-492): `items.treeJewels` may name a node of `tree.ascendancyNodes` that holds a jewel
  socket (`containJewelSocket`: Crystalline Phylactery, 17788, the Lich's); any other ascendancy node errs at its
  `node`. The compile sockets the jewel before the tree goes in, and its stats reach the record at their face value
  (PoB parses the node's "100% increased Effect of bonuses gained from Socketed Jewel" only partly; the bridge's parse
  fix, WU-139, doubles them). PoB refuses a unique, or a jewel with a subtype (a Time-Lost or Timeless jewel), in that
  socket (`Classes/ItemsTab.lua`:2289-2294), so the compile's check reports one as a defect and nothing compiles; V1's
  `ascendancy-jewel` reports any other base than a basic jewel (Ruby, Emerald, Sapphire) PoB takes there, such as a rare
  Diamond, since the node takes only a "non-Unique Basic Jewel".
- **V1's item checks** (D-485, any schema), each finding with `data.path` the item's text:
  - `affix-cap`: each explicit line of a rare (not rune, enchant or implicit lines) against the best its base can roll at
    the stage's item level (69 on `m`, 82 on `b` and `n`, a campaign stage's C1 area level; a card skeleton's rares are
    counted, not capped), summed over the mod groups that write that line (the base's affix table, the tagged
    desecrated mods and an essence's mods, as the lookup counts them), one mod a group, a mod counted only when every
    line it writes is on the item (a group's tiers may word one line two ways, singular and plural, and are no hybrid), within 3 prefixes and 3 suffixes (2 and 2 on a rare jewel) and leaving room for the
    item's other lines. The finding names the cap: an intelligence body armour with Spirit and "+100 to maximum Energy
    Shield" reads `the best is "+96 to maximum Energy Shield"` at item level 82. The hybrid prefix that also writes flat
    Energy Shield (LocalIncreasedEnergyShieldAndBase, +26 to 30) always writes "(39-42)% increased Energy Shield" too, so
    it adds its 30 only on a body that has that line: with "40% increased Energy Shield" on it, the cap is 126. A line
    that only such a hybrid writes, its other line missing, is a finding too. A rare whose lines need more affixes
    than its limit is a finding naming the count; a unique's line outside its data's range is one; a line no mod (or no
    line of the unique's data) matches is a note, never a finding.
  - `sockets`: more rune sockets than the item can have (a unique's own count, its "Has n Augment Sockets" line or its
    data's `Sockets:` line, else its base's count from `data/items/sockets.json`: body armours and two-handers 2, other
    armour, shields, foci and one-handers 1, Corona Amulet, Grasping Ring and Stalking Belt 1, other jewellery, belts and
    quivers 0; +1 on a `Corrupted` unique, never on a rare, which is never corrupted; the Exceptional +1 never counted on a
    designed item), a `Rune:` line beyond the
    sockets, or a rune on an item with no `Sockets:` line (which the compile drops). A socket claim cites the table:
    `data:items/sockets.json#sockets.body-armour`.
  - `ascendancy-jewel`: a jewel other than a non-unique Ruby, Emerald or Sapphire in a socket whose node takes only a
    "non-Unique Basic Jewel".

```json
"tree": {
  …,
  "exclude": [{ "nodes": [45918], "reason": "Mind Over Matter: the build keeps its mana for Arc (D1-build out)" }],
  "end": { "ehp": 21400, "lowestMaxHit": { "type": "physical", "value": 4150 }, "life": 2943, "boss": 405000,
           "bossEntries": [{ "group": 1, "label": "Arc", "figure": 325000 }], "endAfter": "swap" },
  "search": { "swaps": 12, "lastGain": 1.4, "capHit": false, "rebuild": "none: Strength would be 80, under the 112 its gear and gems need, after repair",
              "removed": [], "bossFall": null, "targets": { "ehp": 20500, "maxHit": 4000, "why": "gear moved after D1-tree" },
              "userMoves": 2 }
},
"items": { …, "treeJewels": [{ "node": 17788, "text": "Rarity: Rare\nPhylactery Glimmer\nRuby\n+1% to Maximum Fire Resistance\n15% increased Armour" }] }
```

```json
"prices": [{
  "id": "n-boots", "item": "Sekhema Sandals: 35% movement speed, +100 to maximum Life, +30% to Fire Resistance", "query": { … },
  "amount": 3, "currency": "divine", "date": "2026-11-05", "league": "Runes of Aldur", "status": "ok",
  "note": "14 found, the 5th cheapest",
  "listing": { "corrupted": false, "sockets": 1, "count": 14, "position": 5 },
  "spec": { "base": "Sekhema Sandals",
            "weights": [{ "stat": "FullDPS", "weight": 1 }, { "stat": "TotalEHP", "weight": 0.5 },
                        { "stat": "MovementSpeed", "weight": 0.3, "why": "boots carry the 35% tier (D-440)" }],
            "ranking": [{ "affix": "+# to maximum Life", "gain": 1.8, "weight": 0.012 }],
            "mustHaves": [{ "affix": "#% increased Movement Speed", "tradeId": "explicit.stat_2250533757", "tier": 1, "min": 35, "zeroScored": true, "why": "D-440's tier" }],
            "leftOut": [], "searches": 1 }
}],
"itemSwaps": [{ "stages": ["b", "n"], "slot": "Boots", "from": "Sekhema Sandals: 35% movement speed, +100 to maximum Life",
                "to": "Bones of Ullr", "bossBefore": { "b": 300000, "n": 410000 }, "bossAfter": { "b": 290000, "n": 405000 },
                "reason": "the user asked for the unique; the boss figures fall 1-3% for its minion levels" }]
```

### A granted skill's quality and support slots (D-512, D-359, schema version 11)

The game's rules (the user, 2026-11-08):
- **Quality.** A skill an item grants gains base quality only on a wand, a staff or a sceptre, and it is the item's own
  quality, raised with Arcanist's Etchers. Quarterstaves aren't staves (PoB's staff bases with `subType = "Warstaff"`)
  and pass nothing. A skill another item grants, or a passive grants, has no quality of its own. Skill level and quality
  modifiers, local and global (Dialla's Desire and Loreweave give quality), apply to every granted skill on top, though
  many item-only skills have no quality effect.
- **Support slots.** An item's granted skill has as many support slots as its item's level gives, and Jeweller's Orbs on
  the item add more. A passive's granted skill has as many as character level gives: D-359's estimate, 3 below level 40,
  4 from 40, 5 from 60, which V1's `support-sockets` checks. Neither threshold for items is known, so nothing checks an
  item's granted skill's supports.

In the plan:
- **The item says it.** A wand's, staff's or sceptre's quality is its item text's `Quality:` line, as for any item. An
  item whose text gives less than its base's quality and isn't corrupted gets PoB's default quality, 20, when the compile
  adds it, as PoB adds an item.
- **The gem has quality 0.** A plan's gem for a skill the stage's items or allocated passives grant (the copy that
  carries the skill's supports, PG-108) has `quality: 0`. On schema 11, `compile_check` refuses more, naming the stage,
  the group and the skill and saying where its quality comes from: the item's quality for a wand, staff or sceptre;
  otherwise quality modifiers. The items are the stage's slots and tree jewels; the passives its tree and ascendancy
  nodes.
- **The compile gives the item's quality.** On schema 11, the compile writes the item's quality (as PoB holds it once it
  adds the item) on the plan's copy of a skill the stage's wand, staff or sceptre grants, the gem PoB measures, and in
  the file it composes; stages whose items differ in quality then keep their own skill sets. PoB's own granted group gets
  it too (PG-114's bridge patch). A skill a passive or another item grants stays at the plan's 0. A schema-10 or older
  plan's copy keeps the plan's quality, so its record is as before.

```json
{ "slot": "Weapon 1", "text": "Rarity: Normal\nShrine Sceptre\nQuality: 20\nImplicits: 1\nGrants Skill: Level 20 Purity of Ice" }
```

```json
{ "label": "Purity of Ice", "enabled": true, "role": "utility",
  "gems": [{ "name": "Purity of Ice", "level": 20, "quality": 0, "enabled": true }] }
```

On schema 11 the compile writes this Purity of Ice at the sceptre's quality 20 and measures it there: +8 points of cold
resistance over quality 0 (+0.4% per 1% quality). With `"quality": 5` on the gem, a schema-11 plan is refused: "Purity of Ice is a skill the
Shrine Sceptre in Weapon 1 grants, so its gem has quality 0, not 5 (D-512)".

### A plan read from a player's file and Spirit buffs switched as needed (D-517, D-518, schema version 11)

`plan_from_build` (C-62) reads a player's PoB file into a plan with one **read stage**: id `f`, `progress: "endgame"`, no
variant, its level the file's, its `loadoutName` the loadout's title (a trailing ` (L<n>) {…}` stripped) then
` (L<level>) {f}`. Placing it on the ladder (D-520) gives it its rung's id and variant fields. Each field is a version-11
addition (a plan of version 10 or older errs at it):
- **`stages[].source {kind, name, sha1, loadout}`** (D-517): the file the stage was read from, `builds-folder` (with the
  file's `name`) or `import-code`, its sha1 and the loadout read. Not build content (`buildSha1` leaves out every `source`).
- **`owned: true`** on `items.slots[]`, `items.treeJewels[]` and `skills.groups[]` (D-517): the character's own content,
  exactly as the reader took it from the file, real rolls and all. Only the reader writes it; a design that replaces the
  item or group drops it. The compile's exemptions for owned content are C-41's (D-519).
- **`standIn: true`** on `items.slots[]` and `items.treeJewels[]` (D-517): the slot or jewel socket held an item on a base
  the pin lacks (PG-110), and holds the item text the user gave for it, or the item typed on its plain base.
- **`config.file`** (D-517): the file's config set as set, each PoB input by its name and value (a string, number or
  boolean), the custom modifier box (`customMods`) among them. On a read stage `config.earned` is empty and
  `config.scenario` holds only `enemyIsBoss`, at the file's value (PoB's default when the file sets none), its `source`
  `{file: "source.xml", key: "enemyIsBoss"}` with a `judgment` tag.
- **A group's `switch {when, off}`** (D-518): a Spirit buff switched as needed: in the plan and the guide, off in the
  measured numbers. The group has `enabled: false`; `when` is a short player-facing phrase saying when to switch it on
  ("for bosses", "as needed"), `off` the plan's groups switched off for it (each a group of the stage other than itself):
  on a read plan, the list the user confirmed from the measure's proposal (`plan_from_build`'s `switch_off`), `[]` when
  the user gave none.

```json
{ "label": "Purity of Ice", "enabled": false, "role": "utility", "owned": true, "weaponSet": 2,
  "switch": { "when": "for bosses", "off": [4] },
  "gems": [{ "name": "Purity of Ice", "level": 20, "quality": 0, "enabled": true }] }
```

**How the compile treats them** (C-41, D-518, D-519's compile part):
- **`config.file` is written as set**, after the listed options, each input as PoB's own load writes it; no listed option
  overrides one of its inputs, and the stage gets no reference hit. V2's findings on such a stage are callouts on what
  the player set (`kind: "from-file"` in the record, `(from the file)` in the reply) and never fail its verdict; each file
  input is in `configEffective` with class `file`, and the scenario's `source.xml` entry isn't resolved against the data.
  V2's `unproduced-state` names each file input PoB itself marks invalid ("conditional with missing source"): a state
  nothing in the build produces, such as the Parry debuff with no Parry in the build. A final record's callouts fail no
  checker rule, and a placed read stage's toughness band reads its toughness read (`measures.ehp`), every other stage's its
  `TotalEHP` as before.
- **`measure_as: "non-budget"`** (`compile_plan`, measure-only) measures each read stage (`source`, no `variant`) as the
  non-budget rung: the Pinnacle boss pass with the Arbiter read, the resisting read, the conditioned read and a toughness
  read at that rung's reference hits, each putting the file's configuration back after. The stage keeps no variant, so
  V1's rung rules don't apply; the record gives it `measuredAs` and that rung's `measures`, its `ehp` and `toughness`
  from the toughness read. A read stage's record also gives `spirit`, the Spirit question's figures: PoB's Spirit,
  unreserved and reserved Spirit on the set the stage is measured on, and each plan group's skill that reserves Spirit
  with its reservation.
- **Owned content** keeps the quality its text gives (PoB raises an added item below its base's quality to 20 unless it
  has a `Unique ID:` line or is corrupted, mirrored or a Charm), is measured though PoB marks it legacy or no longer
  obtainable, and passes V1's `sockets`, `affix-cap`, `corruption` and `movement-tier`; in a compile or pricing run the
  checker's `runes`, item `corruption`, both parts of `flasks` (a read stage's empty Flask 1 among them), `rare-title`
  and pricing's `spec` and `listing` pass it too. The record lists its slots (`stages.<id>.owned`). The same content
  without the mark meets every rule.
- **A switched group** is written disabled and carries the switched mark, so PG-106's recount counts its skill slot. Each
  is measured once more with its group on and its `off` groups off, on its own weapon set or else the set the stage is
  measured on: the record's `stages.<id>.switches [{group, off, weaponSet, spiritUnreserved, keyFigures}]`. V1's
  `switched-spirit` names a switch whose measure leaves unreserved Spirit below 0.

### Reference hits and measures (D-353, D-407)

On an endgame stage (one with `variant`), the compiler fills each of the five reference hits the scenario
leaves out (`enemyPhysicalDamage`, `enemyFireDamage`, `enemyColdDamage`, `enemyLightningDamage`,
`enemyChaosDamage`) from the data, at the rung's area level: 69 for `m`, 79 for `b`
(`enemies/waystones.json#area-level.offset` plus the tier, 5 or 15) and `area-level.max`, 82, for `n`. A hit
is the map monsters' damage at that level (`enemies/map-monsters.json#damage.by-level[<level>]`) × (1 + the
top of `mods.increased-monster-damage` / 100), and × the top of `mods.extra-damage-as-element` / 100 for fire,
cold, lightning and chaos, rounded up to a whole number after rounding to 2 decimals (D-254, D-256): 402 and 97
at level 79. A hit the plan lists stays as listed. The record's `configWritten` holds every hit written.

A card skeleton (an endgame stage with no `variant`, `progress` `endgame`) gets the budget rung's hits, the T15 map hit
at area level 79, filled the same way, so its Effective HP compares with the rungs' (D-423). A campaign stage gets none.

The compiler also measures each endgame stage (`stages.<id>.measures` in the record), so no plan needs a
ledger entry for them: `dps` (the main group's Count-scaled figure: its minion's `MinionTotalDPS` when it names a
minion skill, else `TotalDPS`; D-294, D-378), `ehp` (`TotalEHP`), on `b` and `n`
the Arbiter of Divinity's largest hit of each damage type and each mixed hit over the stage's max hit against a
Pinnacle boss (`survives` below 1, else `one-shot`), a rough `clearSpeed` and the player's `movementSpeed`. No ledger
entry is needed for a reference hit, a kill time or hits to kill. Amendment 11's measures (`damage`, `bossGroups`,
`cull`, `trigger`, `sourceTypes`) are described under builds a player would run above; amendment 12's (`toughness`,
the Arbiter rows' hits survived and `avoid`, `damage.resisting`) under the toughness reading below.

A card skeleton (R1b's one endgame stage with no `variant`) is measured too, with the pace measures only (D-407):
its `measures` hold `clearSpeed` and `movementSpeed`, and no `dps`, `ehp` or Arbiter rows. A campaign stage has no
`measures`.

- **`clearSpeed`** is rough, assuming one use kills a normal monster (D-353): `speed` is `band`, the clear skill's
  radius `radiusMetres` banded (below 2 m `slow`, from 2 m `medium`, from 4 m `fast`), a step faster when its gem
  text explodes monsters or spreads an effect on death (`onDeath`) and a step slower when a use takes over 1 second
  (`longUse`). The clear skill is the first enabled `clear` group, else the main group, and a summon's is its
  minion's (D-397); a clear group with `weaponSet: 2` is read from `skillOutputsSet2`, its own set's figures.
  **`noArea`** is true when PoB gives the clear skill no radius, as for a Skeletal Warrior's strike: its band is then
  `slow` for want of an area, not from a small one, and a display says `slow (PoB gives no area)`. With no area,
  **`chains`** and **`projectiles`** (D-491) say how the skill reaches its pack: PoB's `ChainMax` and `ProjectileCount`
  for it (a minion clear skill's `MinionChainMax` and `MinionProjectileCount`), 0 when PoB gives none, so a display reads
  `no area: chains 9, projectiles 1` for Arc; a skill with a radius has neither. The band doesn't move.
- **`movementSpeed`** is PoB's `EffectiveMovementSpeedMod`, the player's movement speed × action speed as a
  multiplier (the sidebar's "Movement Speed Modifier"): 1.25 is +25%. It is null when PoB gives none.
- **`clearSpeed.travel`** (D-427) is the stage's travel skill, beside the movement speed: `{group, skill,
  usesPerSecond}`, the first enabled group, other than the clear group, whose active skill has PoB's Travel skill type
  (`list_gems {skill_type: "Travel"}` lists them), by group number; `skill` is PoB's name for it and `usesPerSecond`
  PoB's `Speed` at its first stat set, from `skillOutputsSet2` for a group with `weaponSet: 2`, else `skillOutputs`
  (null when PoB gives none). It is `null` when the stage has no such skill. PoB gives no distance per use, so no
  pace is computed from it, and the band stays the clear skill's radius.

`compile_plan`'s reply prints a key-figure line after each stage's line (D-356), so a compile needs no read of
the record for these: the headline DPS (the main group's Count-scaled figure, followed by the minion skill's name
when a minion deals it: `DPS 649 (Navira's Fracturing, minion)`), life, energy shield, EHP, the
fire, cold, lightning and chaos resistances, and the stage's V1 and V2 finding counts; on an endgame variant stage
also the Arbiter verdict with its deciding row's hit and ratio (`b`, `n`) and the rough clear speed. A card skeleton's
pace measures and every measured stage's movement speed are in the record only. Numbers are rounded to whole numbers.
On an endgame variant stage (amendment 11, D-437; amendment 12, D-454) the line leads with the named source's damage
figure in place of the headline: `damage <map> against map monsters, <resisting> against resisting rares, <boss>
against a Pinnacle boss` (`measures.damage`), the map figure followed by `(culling at <x>%)` when it carries the cull,
and the minion's name after the boss figure when a minion deals it; a record from before amendment 12, without
`damage.resisting`, keeps `damage <map> against map monsters, <boss> against a Pinnacle boss` (`measures.damage`).
Amendment 12 (D-449) adds `lowest max hit <n> <type>` after `EHP <n>` on a variant stage; the Arbiter part names the
rung's deciding row (its one-shot row with the lowest hits survived, else its row with the largest ratio), and on a
rung with `avoid` it is followed by `hits survived <x>%`, that row's, rounded down to a whole percent so no figure
rounds up across the 80% floor. A named source a meta gem triggers adds `<skill> is triggered by <gem>: PoB rates it at
its hand-cast speed (<n> a second) and doesn't model Energy`, on a card skeleton too.

```
Stage b "Budget (L80) {b}" level 80: V1 fail, V2 pass
  Key figures: damage 5 against map monsters, 5 against resisting rares, 5 against a Pinnacle boss; life 1121; ES 0; EHP 1136; lowest max hit 1121 lightning; resists 0/10/0/0 (fire/cold/lightning/chaos); findings V1 9, V2 0; Arbiter one-shot (worst: lightning hit volatile-explode, 3.54 of max hit); clear slow (rough)
Stage n "Non-budget (L90) {n}" level 90: V1 pass, V2 pass
  Key figures: damage 1500000 against map monsters, 1200000 against resisting rares, 400000 against a Pinnacle boss; life 4000; ES 0; EHP 17900; lowest max hit 3451 physical; resists 75/75/75/0 (fire/cold/lightning/chaos); findings V1 0, V2 0; Arbiter one-shot (worst: physical hit extendo-spear-combo-slam-1, 1.01 of max hit); hits survived 79%; clear fast (rough)
```

### The toughness reading and the resisting figure (D-449, D-454)

Amendment 12 reads how tough a rung is beside its EHP, and how its damage holds against a resisting enemy. Its fields
are additive (`recordVersion` stays 2); a record without them shows the old lines.

- **`toughness`** (every variant stage): `lowestMaxHit {type, value}`, the least of PoB's five `<Type>MaximumHitTaken` of
  the stage's own measure (map monsters), with its type, or null; `immune`, the types PoB makes the build immune to (an
  infinite max hit, which `outputs` leaves out), which the lowest max hit leaves out; `chance {notHit, damage, factor,
  share}`: PoB's `ConfiguredNotHitChance` and `ConfiguredDamageChance` (percent), `factor` = 1 ÷ ((1 − notHit/100) ×
  damage/100), the EHP multiple the chance layers give (null when nothing gets through), and `share` = 1 − 1 ÷ `factor`,
  the part of the EHP that evade, block and deflection make.
- **`toughness.conditioned {ehp, lowestMaxHit}`** (on `n`): the conditioned read, the stage measured again with every
  condition against it: PoB's EHP calc on Unlucky (`EHPUnluckyWorstOf` 2), been hit recently, Wind Dancer at 0 stacks and
  the enemy not blinded, every option put back after, so the saved file's config and `configWritten` are the plan's. The
  toughness band still reads `ehp`, the build's own config.
- **The Arbiter rows** (`b`, `n`) read the Pinnacle pass: its max hits and immune types, right after its first
  calculation, on the stage's own weapon set, under PoB's Pinnacle settings as they are (curses at half effect, the
  enemy's 3% fire, cold and lightning penetration placeholders, enemy level 82). Every hit of the data is read with its
  own ratio: a row keeps its largest hit's `ratio` and `verdict`. A row of a type PoB makes the build immune to is
  `{ratio: 0, verdict: "survives", immune: true}`, and a mixed row's immune part counts 0 (the part carries `immune:
  true`); a max hit of 0 is a one-shot with no ratio. Each row gains `deflectedRatio` and `deflectedVerdict`, its hit
  deflected over the max hit (null when the build doesn't deflect at the Arbiter), and `hitsSurvived`, 0 to 100, the
  least over the type's hits: per hit, 100 when it survives the full hit; else its evade chance plus (100 − the evade
  chance) × the deflect chance / 100 when it survives the deflected hit; else its evade chance. A hit whose data carries
  `hits.<id>.evadable: false` has an evade chance of 0.
- **`arbiter.avoid {accuracy, evade, deflect, deflectEffect, method}`** (`b`, `n`, when the evade or the deflect chance at
  the Arbiter is above 0): the chances at the Arbiter's accuracy, 3,786 (`enemies/arbiter-of-divinity.json#base.accuracy`),
  with no blind and no distance: PoB's melee evade formula on the build's `MeleeEvasion` and PoB's deflect formula on its
  `DeflectionRating`, an unlucky evade or lucky deflect applied as PoB applies them, and PoB's `DeflectEffect`, the share
  of a deflected hit prevented. `method` is how the deflected ratio is read: `pass`, PoB's own max hit in a pass where
  every hit is deflected (the 95% deflect cap lifted for it and put back), or `formula`, the ratio × (1 − `DeflectEffect`
  / 100), exact without armour and optimistic with it, used only when the pass can't make PoB deflect every hit. A
  companion's share of deflected hits (the unique body Forgotten Warden) is already in PoB's max hit, so such a build's
  hits survived reads high (PG-100): `avoid.companionDeflected` then holds that share, in percent, for the gate's note.
- **`damage.resisting`** (every variant stage): the named source's damage figure against the map enemy with 40% fire,
  cold and lightning resistance (the top roll of `enemies/waystones.json#mods.monster-elemental-resistance`), curses at
  full strength, on its own weapon set, by the map figure's rule and with its `CullMultiplier` when the stage states
  `skills.cull`; null when PoB gives none.

```json
"damage": { "map": 1500000, "boss": 400000, "resisting": 1200000 },
"toughness": {
  "lowestMaxHit": { "type": "physical", "value": 3451 },
  "immune": [],
  "chance": { "notHit": 65, "damage": 92, "factor": 3.11, "share": 0.68 },
  "conditioned": { "ehp": 10900, "lowestMaxHit": { "type": "physical", "value": 3451 } }
},
"arbiter": {
  "verdict": "one-shot",
  "worst": { "type": "physical", "hitId": "extendo-spear-combo-slam-1", "ratio": 1.01 },
  "rows": [
    { "type": "physical", "mixed": false, "hitId": "extendo-spear-combo-slam-1", "hit": 3486, "maxHit": 3451,
      "ratio": 1.01, "verdict": "one-shot", "deflectedRatio": 0.61, "deflectedVerdict": "survives", "hitsSurvived": 79.6 }
  ],
  "avoid": { "accuracy": 3786, "evade": 32, "deflect": 70, "deflectEffect": 40, "method": "pass" }
}
```

### Weapon set 2's measure (D-426)

PoB measures a loadout with one weapon set active, the one `items.useSecondWeaponSet` names: passives tagged to a
set apply only while it is active, a skill group follows a set only through the slot it is socketed in, and set 2's
weapons are the `Weapon 1 Swap` and `Weapon 2 Swap` slots. So a stage that **uses weapon set 2** (a node in
`tree.weaponSetNodes.set2`, an item in a Swap slot, or a skill group socketed in one: a group with `weaponSet: 2`, or
PoB's own group for a Swap item's granted skill) is measured twice: with set 2 active, then as the plan says. The record's `stages.<id>.outputsSet2`
is the second weapon set's measure, the same key-figure map as `outputs` (every finite number of PoB's main output,
the minion's as `Minion<Field>`): Life, energy shield, Spirit and `SpiritUnreserved`, the resistances, Full DPS and
the rest, all with set 2 active. `outputs`, `skillOutputs`, the counted figures, the measures and the key-figure line
stay the plan's own set's, set 1's unless `useSecondWeaponSet` is true; a stage measured on set 2 has `outputsSet2`
equal to `outputs`. A stage that doesn't use set 2 has no `outputsSet2`, and compiles as before.

**A skill on a weapon set** (D-426, §24.2). A group's `weaponSet` (`1` or `2`) puts it on that set: the compiler
sockets it in one of the set's two weapon slots, and PoB enables a group only while its slot's set is active
(`Modules/CalcSetup.lua:1728-1729`), so its skill, buff or reservation counts on its own set only. The slot is the
set's main hand (`Weapon 1` for set 1, `Weapon 1 Swap` for set 2, PoB's "Socketed in" choice) unless the item there
grants a skill, then its off-hand (`Weapon 2`, `Weapon 2 Swap`; an empty slot grants none, as a two-hander's set's):
PoB gives an item's granted skill the supports of every group in its slot, which the game doesn't (PG-74). When both
of the set's slots hold an item that grants a skill (a spear and a shield), the group stays in the main hand, and V1
reports `weapon-skill-supports`, naming the granted skill whose figure PoB overstates, its `data` `{group, weaponSet,
slot, skills, supports, path}` (an enabled group, or the main group, with an enabled support). Stages whose items put
the same groups in different slots get separate skill sets. The slot also raises the group's curses in PoB's curse
priority, when more curses are cast than the limit allows (`Modules/CalcPerform.lua:547`: 1000 in a main hand, 4000 in
an off-hand, nothing with no slot); PoB matches triggers by slot only with an item-granted skill
(`Modules/CalcTriggers.lua:35`), which the chosen slot doesn't hold. A group without `weaponSet` gets no slot and is
active on both sets, as before: a buff or a reservation in it counts on each. A group on set 2 makes its stage one that
uses set 2. On such a stage the record gains `stages.<id>.skillOutputsSet2` beside `skillOutputs`: every group's figures
measured with set 2 active, keyed as `skillOutputs` is (`g<group>s<skill>p<statSet>`), so a skill on either set has a
figure of its own: read a set-1 group's in `skillOutputs`, a set-2 group's in `skillOutputsSet2`, and a group on both
sets in either, except on a stage measured with set 2 active (`items.useSecondWeaponSet` true), where both maps are set
2's and no figure is measured on set 1. Its figures are raw (no Count). On a stage measured with set 2 active it is
`skillOutputs` itself; a stage that doesn't use set 2 has none. The clear measure and `travel` read a group on set 2
from `skillOutputsSet2`. V1 reports a group on a set whose weapon slots are both empty as `empty-weapon-set` (the
stage's `items.slots` fill neither `Weapon 1` nor `Weapon 2`, or neither Swap slot), its `data` `{group, weaponSet,
slots, path}`.

```json
"skills": { "groups": [
  { "label": "Boneshatter", "enabled": true, "role": "single_target", "weaponSet": 1, "gems": [ … ] },
  { "label": "Infernal Cry", "enabled": true, "role": "utility", "weaponSet": 2, "gems": [ … ] }
], … }
```

V1's Spirit check reads both sets. PoB's own warning lines are the measured set's ("Your unreserved Spirit is
negative", a `pob-warning`), and on a stage measured on set 1, V1 applies PoB's rule to `outputsSet2` too: a
negative `SpiritUnreserved` there is the `pob-warning` `Your unreserved Spirit is negative on weapon set 2`, its
`data` `{line, set: 2, spirit, unreserved}`, and the line joins `pobWarnings.kept`.

```json
"outputs": { "Life": 274, "Spirit": 130, "SpiritUnreserved": 70, "FullDPS": 20.6, "…": 0 },
"outputsSet2": { "Life": 244, "Spirit": 30, "SpiritUnreserved": -30, "FullDPS": 18.2, "…": 0 }
```

A buff cast from set 2 keeps set 2's effect while set 1 is out, which PoB can't show on set 1: measure it with set 2
active, and carry it to set 1 as a `config.customMods` entry whose `reason` says so (D-293). PoB counts the socketed
supports of both sets, where the game counts only the active set's (PG-71).

### The level the build works from (D-413)

Every compiled stage's record gives `requirements {level, by[]}` (`stages.<id>.requirements`): the highest level
requirement among the stage's equipped items and socketed gems, as PoB computes them, and which items or gems set it.
The endgame guide says when the build comes online from `m`'s.

- A gem's requirement is PoB's for its gem level (the gem's `levelRequirement` at that level, as PoB's skills tab sets
  it), for every gem of the plan's groups, enabled or not; an item's is PoB's `requirements.level` (its text's
  `Requires Level` or `LevelReq`, else its base's, raised to its runes'), for every item in the item slots. These are
  the figures V1's `gem-level-requirement` and `item-level-requirement` compare with the stage's level.
- `level` is the highest of them, at least 1. `by` lists every item and gem whose requirement is `level`, items first
  in slot order, then gems in group order: an item as `{kind: "item", name, slot}`, a gem as `{kind: "gem", name,
  group, gemLevel}`, `group` the plan's group number. `by` is empty when nothing requires a level.

```json
"requirements": { "level": 90, "by": [{ "kind": "gem", "name": "Wolf Pack", "group": 1, "gemLevel": 20 }] }
```

### Shared sets (A-P2)

The compiler gives every stage its own tree, titled `loadoutName`. Stages whose `items` (likewise
`skills`, `config`) are deep-equal share one PoB set, titled `<base> {<ids>}`: `base` is the content's
`setTitle`, else the first sharing stage's `loadoutName` without its ` {<id>}`; `ids` are the sharing
stages' ids in plan order, joined by `,` (D-103). A skill set's content includes the stage's companion, the beast
its Tame Beast gem summons (D-402).

## Fields

`SourceTag` rows follow the source-tag rules above. "Required" says whether the key must be present; a
rule may require an optional key in some cases.

| Path | Type | Required | Rule | Decision |
|---|---|---|---|---|
| `schemaVersion` | `1`, `2`, `3`, `4`, `5`, `6`, `7`, `8`, `9`, `10` or `11` | yes | `11` for a new plan; `1` to `10` are still accepted, each with its version's shape (see older versions above). Any other value, or none, is the only error reported, and it lists the accepted versions `[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]` | C-31, D-167, D-320, D-332, D-351, D-377, D-402, D-418, D-437, D-451, D-452, D-464, D-467, D-469, D-471, D-481, D-483, D-484, D-490, D-492, D-512, D-517, D-518 |
| `roll` | object | yes | The roll the guide is built around | C-31 |
| `roll.className` | string | yes | Non-empty. A PoB2 class, e.g. `Warrior` | C-31 |
| `roll.ascendancy` | string | yes | Non-empty. Its ascendancy, e.g. `Titan` | C-31, D-238 |
| `roll.skill` | string | yes | Non-empty. The rolled skill's name: a skill gem's, or a minion skill's (a command such as Navira's Fracturing); `skills.rolledGroup` names a group holding a gem of this name, or naming it as its `minionSkill` (case-insensitive) | C-31, D-217, D-379 |
| `versions` | object | yes | The versions the plan was written against; the compile record notes each one that differs from the running engine | C-31, D-107 |
| `versions.pobTag` | string | yes | Non-empty. The PoB pin's tag, e.g. `v0.23.1` | D-107 |
| `versions.pobCommit` | string | yes | Non-empty. The pin's commit | D-107 |
| `versions.treeVersion` | string | yes | Non-empty. PoB's passive-tree version, e.g. `0_5` | D-107 |
| `versions.enginePatch` | string | yes | Non-empty. The game patch the engine data targets, e.g. `0.5.4` | D-107 |
| `versions.externalPatch` | string | yes | Non-empty. The patch of the prices and boss data, e.g. `0.5.5` | D-107 |
| `league` | string or null | yes | Non-empty: the pricing league. Null only in an offline run, when every price is `unavailable` with note `offline run` (error at `league`) | C-31, D-233 |
| `stages` | object[] | yes | At least one. Plan order is progression order | C-31 |
| `stages[].id` | string | yes | Letters and digits only (`[A-Za-z0-9]+`), so it works as a brace id. Unique: a repeat errs at the later stage. An id starting `tmp` (`tmpb1`) is a temporary stage, no stage's predecessor (see tree tracks) | A-P1, D-103, D-453 |
| `stages[].loadoutName` | string | yes | Contains `(L<level>)` with the stage's own level, ends with ` {<id>}`, and has no other braces, e.g. `Act 2 (L25) {2}`. Also the stage's tree title | A-P1, D-103, D-138 |
| `stages[].level` | integer | yes | 1 to 100. The level the stage is measured at | D-138 |
| `stages[].progress` | string | yes | A progress key: `start`, `endgame` or `q.<key>` with `<key>` lowercase letters and digits in `-`-joined runs (`q.act-1-clearfell-beira`); a C1 key once the data is loaded | D-214, A-P13 |
| `stages[].variant` | `entering-maps`, `budget` or `non-budget` | no | Marks an endgame variant stage, a rung of the endgame ladder: `entering-maps` (stage `m`, between the campaign's end and `b`; schema version 2), `budget` (`b`) or `non-budget` (`n`). `variant`, `ascendancyPoints` and `variantBasis` are all present or all absent; a missing one errs at its own path. Every variant-stage rule applies to each rung alike | C-31, D-193, D-281 |
| `stages[].ascendancyPoints` | integer | no | 0 to 8. The variant's ascendancy points | D-193 |
| `stages[].variantBasis` | object | no | Where the variant's level, gem levels and ascendancy points come from | D-193 |
| `stages[].variantBasis.level` | object (SourceTag) | yes | The source of the stage's level | D-193 |
| `stages[].variantBasis.level.kind` | source kind | yes | See source tags | C-30 |
| `stages[].variantBasis.level.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].variantBasis.level.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].variantBasis.level.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].variantBasis.level.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `stages[].variantBasis.gemLevels` | object (SourceTag) | yes | The source of the gem levels | D-193 |
| `stages[].variantBasis.gemLevels.kind` | source kind | yes | See source tags | C-30 |
| `stages[].variantBasis.gemLevels.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].variantBasis.gemLevels.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].variantBasis.gemLevels.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].variantBasis.gemLevels.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `stages[].variantBasis.ascendancyPoints` | object (SourceTag) | yes | The source of the ascendancy points | D-193 |
| `stages[].variantBasis.ascendancyPoints.kind` | source kind | yes | See source tags | C-30 |
| `stages[].variantBasis.ascendancyPoints.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].variantBasis.ascendancyPoints.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].variantBasis.ascendancyPoints.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].variantBasis.ascendancyPoints.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `stages[].chaosResistException` | object | no | Only on an endgame variant stage (one with `variant`). Lets the survival floor accept uncapped chaos resistance, with a finding. Use it only when capping chaos resistance is infeasible | D-234 |
| `stages[].chaosResistException.reason` | string | yes | Non-empty. What makes the cap infeasible, e.g. Chaos Inoculation, or no slot that can carry chaos resistance without dropping a core item or breaking the budget | D-234 |
| `stages[].chaosResistException.tag` | object (SourceTag) | yes | The source of the reason | D-234 |
| `stages[].chaosResistException.tag.kind` | source kind | yes | See source tags | C-30 |
| `stages[].chaosResistException.tag.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].chaosResistException.tag.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].chaosResistException.tag.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].chaosResistException.tag.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `stages[].tree` | object | yes | The stage's passive tree | C-31 |
| `stages[].tree.nodes` | integer[] | yes | Every allocated non-ascendancy node id, a complete list connected to the class start through listed nodes. The class start node, which PoB allocates itself, isn't listed. Existence and connectivity are checked at compile. A node a radius jewel of the stage frees needs no path: From Nothing's radius around the keystone it names, or Controlled Metamorphosis' around its socket, while the jewel sits in a socket the tree connects (B3); a node hanging on such a node outside the radius still needs one. A jewel socket a jewel grants needs no path either, and is listed: Voices, in a socket the tree connects, grants the Sinister Jewel sockets 62152, 26178, 23960, 39087 and 3367, in that order, as many as its "Allocates <n> Sinister Jewel sockets" says, and PoB allocates them all (no point), so the stage lists each one it grants and no other Sinister socket (B3). A node whose unlock constraint is unmet (most name the Oracle's The Unseen Path, 5571) is refused at compile (D-383). The tree's shape is V1's `tree-shape`: a tree is a connected group of these nodes, the start not counted; each start holds at most one tree, which may touch two of its exits; an alternate start (Path of the Sorceress, 12795) holds a tree only while its node is listed (D-360, D-364). A socketed Split Personality opens the start its variant names when the tree reaches its socket without that start (any schema): that start holds one tree too (see the tree search's figures and the finishing touches above, D-463) | C-31, D-213, D-360, D-364, D-383, D-463 |
| `stages[].tree.ascendancyNodes` | integer[] | yes | Every allocated ascendancy node id, without the ascendancy's start node, which PoB allocates itself | C-31 |
| `stages[].tree.weaponSetNodes` | object | yes | The nodes tagged to weapon set 1 or 2. A tagged node paths only through untagged nodes and nodes of its own set | C-31, D-213 |
| `stages[].tree.weaponSetNodes.set1` | integer[] | yes | Each node is in `tree.nodes` (error at `set1[n]`) | C-31 |
| `stages[].tree.weaponSetNodes.set2` | integer[] | yes | Each node is in `tree.nodes` and not in `set1` (error at `set2[n]`) | C-31 |
| `stages[].tree.attributeChoices` | object[] | yes | The attribute picked on each `+5 to any Attribute` node | C-31 |
| `stages[].tree.attributeChoices[].node` | integer | yes | In `tree.nodes` | C-31 |
| `stages[].tree.attributeChoices[].attribute` | `strength`, `dexterity` or `intelligence` | yes | The attribute the node grants | C-31 |
| `stages[].tree.variantChoices` | object[] | no | The option picked on each allocated multiple-choice node of the 1.0 tree (sixteen ascendancy nodes: Pathfinder's Path Seeker, a Knight's Bannerlord, ...). Allocated without a choice such a node has no stats, so `compile_check` refuses it; it also refuses a choice on a node that isn't one and an option the node lacks. An option that lets the tree start from another class's start (`AlternateClassStart`) opens that start while its node is reached | D-526 |
| `stages[].tree.variantChoices[].node` | integer | yes | In `tree.nodes` or `tree.ascendancyNodes`, at most one choice per node | D-526 |
| `stages[].tree.variantChoices[].option` | integer | yes | Positive. The option's effect id, as PoB saves it (`<VariantOverride nodeId effectId>`) | D-526 |
| `stages[].tree.needs` | object[] | no | What the tree keeps whatever node power says: sustain, an attribute a gem needs, area for clear, a boss-only gain, a node that grants the skill (see a tree's needs above). Schema version 6 | D-418 |
| `stages[].tree.needs[].nodes` | integer[] | yes | At least one. The nodes the need keeps, each in `tree.nodes` (error at `nodes[k]`) | D-418 |
| `stages[].tree.needs[].stat` | string | no | Non-empty. The node power stat that measures the need, by PoB's id (`ManaRegen`), when PoB has one | D-418 |
| `stages[].tree.needs[].claim` | string | no | Non-empty. The id of the stage's `reason` claim saying why; set by D1-finish. Missing, or naming no claim of the stage, V1 reports `missing-reason`. Left out of `buildSha1` | D-266, D-418 |
| `stages[].tree.scales` | string | no | Non-empty. One short line naming the stats that scale the stage; up to schema 7, a stage whose scaling differs from the one before it is a respec stage (see tree tracks). Schema version 7 | D-438 |
| `stages[].tree.start` | object | no | D1-tree's figures at the start of its search, after the floor and the user's requests; kept on a gate's `tree-swap` retry (see the tree search's figures above). No compile reads it. Schema version 9 | D-467, D-468 |
| `stages[].tree.start.ehp` | number | yes | The stage's `TotalEHP` | D-467 |
| `stages[].tree.start.lowestMaxHit` | object | yes | The least of PoB's five maximum hits taken, with its type (`measures.toughness.lowestMaxHit`) | D-467 |
| `stages[].tree.start.lowestMaxHit.type` | `physical`, `fire`, `cold`, `lightning` or `chaos` | yes | The hit's damage type | D-467 |
| `stages[].tree.start.lowestMaxHit.value` | number | yes | The maximum hit | D-467 |
| `stages[].tree.start.life` | number | yes | The stage's Life (shown, not a target) | D-467 |
| `stages[].tree.start.boss` | number or null | yes | The boss figure: the ledger's `boss_<stage>` when the plan has one, else `measures.damage.boss`; null on a rung with none | D-468 |
| `stages[].tree.start.bossEntries` | object[] | yes | Each boss-rotation entry's figure (none without a rotation) | D-468 |
| `stages[].tree.start.bossEntries[].group` | integer | yes | At least 1. The entry's group | D-468 |
| `stages[].tree.start.bossEntries[].label` | string | yes | Non-empty. The entry's name as the gate shows it | D-468 |
| `stages[].tree.start.bossEntries[].figure` | number | yes | The entry's figure | D-468 |
| `stages[].tree.end` | object | no | The same figures on D1-tree's finished tree, before D1-finish (see the tree search's figures above). No compile reads it. Schema version 9 | D-467, D-468 |
| `stages[].tree.end.ehp` | number | yes | The stage's `TotalEHP` | D-467 |
| `stages[].tree.end.lowestMaxHit` | object | yes | The least of PoB's five maximum hits taken, with its type (`measures.toughness.lowestMaxHit`) | D-467 |
| `stages[].tree.end.lowestMaxHit.type` | `physical`, `fire`, `cold`, `lightning` or `chaos` | yes | The hit's damage type | D-467 |
| `stages[].tree.end.lowestMaxHit.value` | number | yes | The maximum hit | D-467 |
| `stages[].tree.end.life` | number | yes | The stage's Life (shown, not a target) | D-467 |
| `stages[].tree.end.boss` | number or null | yes | The boss figure: the ledger's `boss_<stage>` when the plan has one, else `measures.damage.boss`; null on a rung with none | D-468 |
| `stages[].tree.end.bossEntries` | object[] | yes | Each boss-rotation entry's figure (none without a rotation) | D-468 |
| `stages[].tree.end.bossEntries[].group` | integer | yes | At least 1. The entry's group | D-468 |
| `stages[].tree.end.bossEntries[].label` | string | yes | Non-empty. The entry's name as the gate shows it | D-468 |
| `stages[].tree.end.bossEntries[].figure` | number | yes | The entry's figure | D-468 |
| `stages[].tree.end.endAfter` | `swap` | no | Set when a one-item swap's measure-only compile rewrote these end figures (`tree.start` stays as written; see items as specs above). Schema version 10 | D-481 |
| `stages[].tree.search` | object | no | What D1-tree's search did on the rung (see the tree search's figures above). No compile reads it. Schema version 9 | D-467, D-468 |
| `stages[].tree.search.swaps` | integer | yes | At least 0. The swaps tried, undone ones included | D-467 |
| `stages[].tree.search.lastGain` | number or null | yes | The last swap's Main damage gain in percent; null for none | D-467 |
| `stages[].tree.search.capHit` | boolean | yes | Whether the cap of 30 swaps was hit | D-467 |
| `stages[].tree.search.rebuild` | string | yes | `taken`, `none`, `undone: <why>` or, from schema version 10, `none: <the tool's reason>` for a rebuild the tool calls illegal (error at `rebuild` otherwise) | D-467, D-490 |
| `stages[].tree.search.removed` | object[] | yes | The passives the rebuild removed whose lines name another skill the build uses | D-467 |
| `stages[].tree.search.removed[].names` | string[] | yes | At least one. The removed passives' names | D-467 |
| `stages[].tree.search.removed[].skill` | string | yes | Non-empty. The skill their lines serve | D-467 |
| `stages[].tree.search.bossFall` | string or null | yes | Non-empty: the designer's reason when the boss figure or an entry fell from `tree.start` to `tree.end`; null when none fell | D-468 |
| `stages[].tree.search.targets` | object | no | The targets the search used: when gear moved after D1-tree, per figure the lower of `tree.start` and the rung's compile. Schema version 10 | D-490 |
| `stages[].tree.search.targets.ehp` | number | yes | The `TotalEHP` target | D-490 |
| `stages[].tree.search.targets.maxHit` | number | yes | The lowest-max-hit target | D-490 |
| `stages[].tree.search.targets.why` | string | yes | Non-empty. Where the targets come from | D-490 |
| `stages[].tree.search.userMoves` | integer | no | At least 0. The user's own tree moves, apart from the search's `swaps`. Schema version 10 | D-490 |
| `stages[].tree.exclude` | object[] | no | The rung's nodes the tree search may never add (node power's `exclude`), from D1-build's "out" decisions and D1-tree's. Schema version 10 | D-490 |
| `stages[].tree.exclude[].nodes` | integer[] | yes | At least one. Nodes the stage's tree doesn't hold (a node of `tree.nodes` errs at `nodes[m]`) | D-490 |
| `stages[].tree.exclude[].reason` | string | yes | Non-empty. Why the nodes stay out (error at `reason` without one) | D-490 |
| `stages[].respec` | object | no | Schema version 7 and earlier: present wherever the tree drops a node the previous stage on its track had (see tree tracks); the guide lists it with its gold cost. A schema-8 plan has none: each loadout's tree is its own, and a respec errs here | D-144, D-282, D-452 |
| `stages[].respec.dropped` | integer[] | yes | Exactly the node ids dropped from the tree of the previous stage on its track | D-144, D-282 |
| `stages[].respec.goldCost` | object | yes | The respec's gold cost | D-144 |
| `stages[].respec.goldCost.value` | number | yes | At least 0 | D-144 |
| `stages[].respec.goldCost.source` | object (SourceTag) | yes | The source of the cost | D-144 |
| `stages[].respec.goldCost.source.kind` | source kind | yes | See source tags | C-30 |
| `stages[].respec.goldCost.source.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].respec.goldCost.source.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].respec.goldCost.source.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].respec.goldCost.source.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `stages[].respec.note` | string | yes | Non-empty. Why the tree changes | D-144 |
| `stages[].items` | object | yes | The item set. Stages with deep-equal `items` share one set | C-31, A-P2 |
| `stages[].items.setTitle` | string | no | Non-empty, no braces. The shared set's base title | A-P2 |
| `stages[].items.slots` | object[] | yes | One entry per filled slot: its item's text, or (schema 9) on a Swap weapon slot `sameAs` | C-31, D-464 |
| `stages[].items.slots[].slot` | item slot | yes | One of `Weapon 1`, `Weapon 1 Swap`, `Weapon 2`, `Weapon 2 Swap`, `Helmet`, `Body Armour`, `Gloves`, `Boots`, `Amulet`, `Ring 1`, `Ring 2`, `Ring 3`, `Belt`, `Charm 1`, `Charm 2`, `Charm 3`, `Flask 1`, `Flask 2`. Unique within `slots` (a repeat errs at the later entry) | C-31 |
| `stages[].items.slots[].text` | string | no | Non-empty. Required unless the entry has `sameAs` (schema 9, D-464), and never with it (error at `text` without either, at `sameAs` with both). The item in PoB's item-text form (a `Rarity:` line, the name, the base for a rare or unique, then mod lines), lines joined by `\n`. Parsed at compile; a text with no `Implicits:` line, not a unique, gets its base's implicits (see a base's implicits above) | C-31, D-435 |
| `stages[].items.slots[].sameAs` | item slot | no | A pinned weapon (see the tree search's figures and the finishing touches above): on `Weapon 1 Swap` it names `Weapon 1`, on `Weapon 2 Swap` `Weapon 2`, a slot the stage fills with `text`; the compile puts that one item in both slots. Any other slot or pair, or a named slot without text, errs here. Schema version 9 | D-464 |
| `stages[].items.slots[].owned` | `true` | no | The character's own item, as the file reader (`plan_from_build`) took it from the file; only the reader writes it, and a design that replaces the item drops it (see a plan read from a player's file above). Schema version 11 | D-517 |
| `stages[].items.slots[].standIn` | `true` | no | The slot held an item on a base the pin lacks (PG-110) and holds the text the user gave, or the item on its plain base. Schema version 11 | D-517 |
| `stages[].items.treeJewels` | object[] | yes | The jewels socketed in the tree | C-31 |
| `stages[].items.treeJewels[].node` | integer | yes | A jewel-socket node in `tree.nodes` or, from schema version 10, an ascendancy jewel socket in `tree.ascendancyNodes` (Crystalline Phylactery, 17788); any other ascendancy node errs here | C-31, D-492 |
| `stages[].items.treeJewels[].text` | string | yes | Non-empty. The jewel's item text | C-31 |
| `stages[].items.treeJewels[].owned` | `true` | no | The character's own jewel, as the file reader took it. Schema version 11 | D-517 |
| `stages[].items.treeJewels[].standIn` | `true` | no | The socket held a jewel on a base the pin lacks (PG-110) and holds the text the user gave, or the jewel on its plain base. Schema version 11 | D-517 |
| `stages[].items.toggles` | object[] | yes | Flask and charm activation, kept on the item set as PoB does. An active toggle is earned state, produced by the item in its slot | C-31, C-32 |
| `stages[].items.toggles[].slot` | `Flask 1`, `Flask 2`, `Charm 1`, `Charm 2` or `Charm 3` | yes | The flask or charm slot | C-31 |
| `stages[].items.toggles[].active` | boolean | yes | Whether it is active when the stage is measured | C-32 |
| `stages[].items.toggles[].uptime` | string | no | Non-empty. Required when `active` is true: how often it is up | C-32 |
| `stages[].items.useSecondWeaponSet` | boolean | yes | Whether weapon set 2 is the one in use | C-31 |
| `stages[].items.anoint` | object | no | The notable the stage's amulet is anointed with (see the anoint above). Only on the `budget` and `non-budget` rungs: on `entering-maps` or a campaign stage it errs here. The compile refuses a notable without a three-emotion recipe, one the stage's tree allocates, or a stage without an amulet. Schema version 3 | C-31, D-358 |
| `stages[].items.anoint.notable` | string | yes | Non-empty. The notable's PoB name, e.g. `Unbending`, matched ignoring case; written as `{enchant}Allocates <notable>` on the amulet | D-358 |
| `stages[].items.anoint.reason` | string | yes | Non-empty. Why this notable: what it adds, and why it isn't on the tree | D-358 |
| `stages[].items.bootsException` | object | no | Why the stage's boots may carry less movement speed than their tier; with it V1's `movement-tier` becomes the note `boots-exception` when it holds (see V1's boots check above). Not part of the item set's content. Schema version 7 | D-440 |
| `stages[].items.bootsException.kind` | `travel` or `unique` | yes | `travel`: the build moves with its travel skill (V1 needs one in the stage); `unique`: the unique boots are required for another mechanic (V1 needs unique boots) | D-440 |
| `stages[].items.bootsException.reason` | string | yes | Non-empty. For `travel`, the affix the boots slot gains in place of the speed; for `unique`, what the boots give and why it's worth at least the speed they give up | D-440 |
| `stages[].skills` | object | yes | The skill set. Stages with deep-equal `skills` share one set | C-31, A-P2 |
| `stages[].skills.setTitle` | string | no | Non-empty, no braces. The shared set's base title | A-P2 |
| `stages[].skills.groups` | object[] | yes | The socket groups, in order; other fields index them from 1 | C-31 |
| `stages[].skills.groups[].label` | string | no | Non-empty | C-31 |
| `stages[].skills.groups[].enabled` | boolean | yes | Whether the group is enabled | C-31 |
| `stages[].skills.groups[].role` | `clear`, `single_target`, `utility` or `leveling` | yes | The group's job; the rolled-skill gate compares the rolled skill with the stage's other skills of its role | D-217 |
| `stages[].skills.groups[].gems` | object[] | yes | At least one gem, the active skill first | C-31 |
| `stages[].skills.groups[].gems[].name` | string | yes | Non-empty. The gem's PoB name, e.g. `Boneshatter`, `Rage I`. An unknown gem fails the compile, with suggestions | C-31 |
| `stages[].skills.groups[].gems[].level` | integer | yes | At least 1 | C-31, D-193 |
| `stages[].skills.groups[].gems[].quality` | integer | yes | At least 0. A gem for a skill the stage's items or allocated passives grant has 0; on schema 11 `compile_check` refuses more (see a granted skill's quality above) | C-31, D-512 |
| `stages[].skills.groups[].gems[].enabled` | boolean | yes | Whether the gem is enabled | C-31 |
| `stages[].skills.groups[].gems[].corrupt` | `plus_one_level` | no | The skill gem corrupted to +1 level: PoB calculates it one level higher; V1's `gem-availability` reads `level`. On `m`, a campaign stage or a card skeleton, or on a support gem, V1 reports `corruption` (see the tree search's figures and the finishing touches above). Schema version 9 | D-471 |
| `stages[].skills.groups[].count` | integer | no | At least 1; 1 when absent. How many copies of the group act at once (see Count above). It is the group's Count in PoB (`groupCount`) in every stage and both modes; on the `rolledGroup` PoB's Full DPS counts it; the compile record applies it to every group's figures. Schema version 2 | C-31, D-293, D-320, D-493 |
| `stages[].skills.groups[].countReason` | string | no | Non-empty. Why `count` copies act at once; needed when `count` is above 1, else V1 reports `missing-reason`. Schema version 2 | D-293, D-322 |
| `stages[].skills.groups[].minionSkill` | string | no | Non-empty. The skill the group's summon's minion uses, as the gem lookup names it (see a minion's skill above). The group holds exactly one summon; the compile resolves the name against the minion's skill list, ignoring case, and refuses a name it can't use, listing its skills. The group's damage figure is then its minion's `MinionTotalDPS`. Schema version 4 | D-377, D-378 |
| `stages[].skills.groups[].minionStatSet` | integer | no | At least 1; 1 when absent. The minion skill's stat set; only with `minionSkill`. The compile refuses one beyond the skill's stat sets. Schema version 4 | D-377 |
| `stages[].skills.groups[].weaponSet` | `1` or `2` | no | The weapon set the group is on: the compiler sockets it in one of that set's weapon slots, the main hand unless its item grants a skill (PG-74; see a skill on a weapon set above), so PoB enables it only while that set is active. Absent, it is active on both sets. A group on set 2 makes the stage one that uses set 2; V1 reports a group on a set whose weapon slots are empty (`empty-weapon-set`). Schema version 6 | D-426 |
| `stages[].skills.groups[].owned` | `true` | no | The character's own group, as the file reader took it. Schema version 11 | D-517 |
| `stages[].skills.groups[].switch` | object | no | A Spirit buff switched as needed: in the plan and the guide, off in the measured numbers; the group has `enabled: false` (error at `enabled` otherwise). Schema version 11 | D-518 |
| `stages[].skills.groups[].switch.when` | string | yes | Non-empty. When to switch it on, a short player-facing phrase ("for bosses", "as needed") | D-518 |
| `stages[].skills.groups[].switch.off` | integer[] | yes | The plan's groups switched off for it, each a group of the stage other than this one (error at `off[n]`); on a read plan, the list the user confirmed (`plan_from_build`'s `switch_off`), `[]` without one | D-518 |
| `stages[].skills.main` | object | yes | The main skill selection | C-31, C-44 |
| `stages[].skills.main.group` | integer | yes | At least 1. The main skill's group, the same in every stage (error at the stage that differs from `stages[0]`) | C-31 |
| `stages[].skills.main.activeSkill` | integer | yes | At least 1. The active skill within that group; when the group names a `minionSkill`, its summon | C-31, C-44, D-377 |
| `stages[].skills.main.statSet` | integer | no | At least 1. The active skill's stat set | C-44 |
| `stages[].skills.rolledGroup` | integer | no | At least 1. The group holding a gem named `roll.skill`, or naming `roll.skill` as its `minionSkill` (its summon's minion casts it). Set wherever the stage has the rolled skill; required on an endgame variant stage. The compiler puts this group, and only it, in PoB's Full DPS, with its `count` (1 when it has none) | D-217, D-293, D-337, D-379, D-493 |
| `stages[].skills.cull` | string | no | Non-empty. The culling source and the button that uses it; with it the map damage figure carries the named source's `CullMultiplier` and the record gains `measures.cull`. Not part of the skill set's content. Schema version 7 | D-437 |
| `stages[].skills.engagement` | object | no | How close the character stands while it deals its damage, which picks the non-budget toughness target; the run checker requires it on the non-budget rung of a new run. Not part of the skill set's content. Schema version 7 | D-441 |
| `stages[].skills.engagement.kind` | `close` or `distance` | yes | `close`: in or next to the pack or the boss; `distance`: well away | D-441 |
| `stages[].skills.engagement.reason` | string | yes | Non-empty. Why, from how the build plays | D-441 |
| `stages[].skills.boss` | object | no | The boss rotation (see builds a player would run above); without it, the named source alone. Not part of the skill set's content. Schema version 7 | D-447 |
| `stages[].skills.boss.entries` | object[] | yes | At least one. Every skill the build presses or procs on a boss, each one figure | D-447 |
| `stages[].skills.boss.entries[].group` | integer | yes | At least 1. One of the stage's groups (error at `entries[k]`) | D-447 |
| `stages[].skills.boss.entries[].activeSkill` | integer | yes | At least 1. The active skill in that group; a Cast on Critical group names its spell. Checked against PoB at compile (error at `entries[k]`) | D-447 |
| `stages[].skills.boss.entries[].statSet` | integer | yes | At least 1. The active skill's stat set; checked against PoB at compile (error at `entries[k]`) | D-447 |
| `stages[].skills.boss.entries[].turns` | boolean | no | `true` when the entry takes turns with another (a filler between cooldowns, a charge builder and its finisher) | D-447 |
| `stages[].skills.boss.note` | string | yes | Non-empty. How the fight goes: the order, what waits on a cooldown or on charges, what takes turns | D-447 |
| `stages[].config` | object | yes | The config set: earned player state and scenario inputs. Each option appears once across `earned` and `scenario`. Stages with deep-equal `config` share one set | C-32, A-P2 |
| `stages[].config.setTitle` | string | no | Non-empty, no braces. The shared set's base title | A-P2 |
| `stages[].config.earned` | object[] | yes | Earned player state: stacks, charges, conditions, each with what produces it | C-32, D-114 |
| `stages[].config.earned[].option` | string | yes | Non-empty. A PoB config option, e.g. `multiplierRage`. Appears once across both lists (a repeat errs at the later entry) | C-32 |
| `stages[].config.earned[].value` | boolean, number or string | yes | The value written | C-32 |
| `stages[].config.earned[].producer` | object | no | Required when the value is on: what produces the state in this stage. The config check (V2) confirms it exists and is in the stage | A-P5, D-114, D-221 |
| `stages[].config.earned[].producer.kind` | `item`, `gem`, `passive`, `skill`, `flask` or `charm` | yes | The producer's kind | C-32 |
| `stages[].config.earned[].producer.name` | string | yes | Non-empty. Its name as PoB has it | C-32 |
| `stages[].config.earned[].uptime` | string | no | Non-empty. Required when the value is on: how the state is kept up | A-P5, C-32 |
| `stages[].config.scenario` | object[] | yes | Scenario inputs: enemy level, `enemyIsBoss`, enemy damage and resistances, waystone modifiers, quest rewards, the resistance penalty. On an endgame stage the compiler fills each reference hit (`enemy<Type>Damage`) the list leaves out, from the data at the rung's area level (see reference hits above, D-353). Must list `enemyIsBoss`, which the compiler writes into every config set (error at `config.scenario`). The config check (V2) reports `default-unlisted` for every option PoB has on by default (`resistancePenalty`) or fills from a placeholder that this stage doesn't list and `data/config-baseline.json` doesn't cover. The list covers an option PoB shows only for some builds (a skill's toggle, such as `FlickerStrikeBypassCD`) only while PoB hides it, so list it in `earned`, with its producer and uptime, once the stage has that skill (D-250). On a boss stage (`enemyIsBoss` other than `None`) list the enemy's level, armour, evasion, resistances and crit here, citing E1 (D-252). A reward quest's checkbox is on by default and in the baseline list; list it `false` in `earned` while its quest is beyond `progress` (`quest-not-reached`). A reward choice (a quest whose C1 data has `q.<key>.options`) defaults to Nothing; once the stage's `progress` is at or after its quest, list the pick here: `option` the quest's `q.<key>.pob-config-key`, `value` one of the options exactly, `source` `{file: "campaign/progress.json", key: "q.<key>.options[<i>]"}`, the same pick on every such campaign stage (the run checker holds a build-guide plan to it, D-265) | C-32, D-119, A-P4, D-212, D-230, D-250, D-252, D-265 |
| `stages[].config.scenario[].option` | string | yes | Non-empty. A PoB config option. Appears once across both lists (a repeat errs at the later entry) | C-32 |
| `stages[].config.scenario[].value` | boolean, number or string | yes | The value written, taken from the cited fact | C-32 |
| `stages[].config.scenario[].source` | object | yes | The C1/E1 fact the value comes from | C-32, C-35 |
| `stages[].config.scenario[].source.file` | string | yes | Non-empty. A data file relative to `data/`, e.g. `campaign/limits.json` | C-35, A-P11 |
| `stages[].config.scenario[].source.key` | string | yes | Non-empty. A fact id, optionally followed by `[<member>]` to pick one member, e.g. `life.by-level[79]` | C-35 |
| `stages[].config.scenario[].tag` | object (SourceTag) | yes | The fact's own tag, copied with its value | D-168 |
| `stages[].config.scenario[].tag.kind` | source kind | yes | See source tags | C-30 |
| `stages[].config.scenario[].tag.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].config.scenario[].tag.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].config.scenario[].tag.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].config.scenario[].tag.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `stages[].config.customMods` | object[] | no | Custom modifiers: hand-calculated effects, written into PoB's custom modifier box after `earned` and `scenario`, one line per entry (see custom modifiers above). The compile record marks every figure of the stage. From version 2 on, `customMods` is never an `earned` or `scenario` option. Schema version 2 | C-32, D-293, D-320 |
| `stages[].config.customMods[].text` | string | yes | Non-empty, one line. A PoB modifier line, e.g. `10% more Damage`; a line PoB can't parse whole fails the compile | D-293 |
| `stages[].config.customMods[].reason` | string | no | Non-empty. What the line stands for and how it was worked out; without it, V1 reports `missing-reason`. On a schema-8 plan, a line that adds a pool or defence names its coverage result, `coverage: <status>`, or V1 reports `custom-defence` (see custom modifiers above). On schema 9 required and one line, with no line break (error here), and written as the comment line `# <reason>` before the line; a reason whose comment PoB parses whole fails the compile | D-293, D-322, D-451, D-469 |
| `stages[].config.file` | object | no | The file's config set as set, by PoB input name: each value a string, number or boolean, the custom modifier box (`customMods`) among them. On a read stage `earned` is empty and `scenario` holds only `enemyIsBoss`, from the file (see a plan read from a player's file above). Schema version 11 | D-517 |
| `stages[].companion` | object | no | The stage's tamed beast: its species and the rare monster modifiers it keeps (see a tamed beast above). The stage holds exactly one `Tame Beast` gem, enabled, in an enabled group, which the compile turns into the beast. Schema version 5 | D-402 |
| `stages[].companion.species` | string | yes | Non-empty. The beast, as PoB's beast library names it (ignoring case), or its monster id when several beasts share the name; the compile refuses a species the library lacks or a shared name | D-402 |
| `stages[].companion.mods` | string[] | yes | The kept modifiers' ids in `data/monsters/monster-mods.md`, at most 4, each once; `[]` for none. Each is applied by its row's model: `stats` as custom-modifier estimates, `condition` as its config option, `none` not at all. An id the table lacks errs here; an option a `condition` row writes errs where the stage lists it too | D-402 |
| `stages[].defence` | object | no | The stage's defence plan (see defence that holds above): its base family and its layers by role. D1-build writes it on `n`; the run checker requires it there in a revision-12 run, not the schema. Not part of any set's content. Schema version 8 | D-451 |
| `stages[].defence.base` | `armour`, `evasion`, `energy shield`, `armour/evasion`, `armour/energy shield` or `evasion/energy shield` | yes | The bases' attribute family, which follows the class's attributes | D-451 |
| `stages[].defence.chance` | string | yes | Non-empty. The chance layers (evade, deflect, block), names only | D-451 |
| `stages[].defence.mitigation` | string | yes | Non-empty. The mitigation (armour, resistances, damage taken), names only | D-451 |
| `stages[].defence.pool` | string | yes | Non-empty. The pool (life, energy shield, mana under damage taken from mana first), names only | D-451 |
| `stages[].defence.physicalHit` | string | yes | Non-empty. What holds the Arbiter's physical hit, names only | D-451 |
| `stages[].source` | object | no | The file a read stage was read from (see a plan read from a player's file above). Not build content. Schema version 11 | D-517 |
| `stages[].source.kind` | `builds-folder` or `import-code` | yes | A builds-folder file, or an import code | D-517 |
| `stages[].source.name` | string | no | Non-empty. The builds-folder file's name | D-517 |
| `stages[].source.sha1` | string | yes | 40 lowercase hex digits: the sha1 of the decoded file, as `source.xml` in the run folder keeps it | D-517 |
| `stages[].source.loadout` | string | yes | Non-empty. The title of the loadout read | D-517 |
| `stages[].claims` | object[] | yes | The stage's claims, each with its source | C-30, D-105 |
| `stages[].claims[].id` | string | yes | Non-empty | C-30 |
| `stages[].claims[].text` | string | yes | Non-empty. The claim as the guide states it | C-30 |
| `stages[].claims[].kind` | `hinge` or `reason` | no | Why the claim is written: a fact whose being wrong would make the build fail at its rung (`hinge`), or a reason resting on a measurement (`reason`). Schema version 3 | D-351 |
| `stages[].claims[].source` | object (SourceTag) or string | yes | A source tag, or a citation: `ledger:<id>` or `price:<id>` naming an existing entry, or `data:<file>#<key>` naming a C1/E1 fact | C-30, D-232, D-237 |
| `stages[].claims[].source.kind` | source kind | yes | See source tags | C-30 |
| `stages[].claims[].source.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `stages[].claims[].source.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `stages[].claims[].source.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `stages[].claims[].source.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `ledger` | object[] | yes | Derived numbers, evaluated from the compile record on every compile | C-33, D-170 |
| `ledger[].id` | string | yes | `[A-Za-z_][A-Za-z0-9_]*`; unique. What a `ledger:<id>` claim cites | C-33 |
| `ledger[].claim` | string | yes | Non-empty. The claim the number supports | C-33 |
| `ledger[].formula` | string | yes | Parses as a ledger formula, and each reference names an input of this entry or a plan stage | C-33, D-163, D-170 |
| `ledger[].inputs` | object[] | yes | The named constants the formula uses | C-33 |
| `ledger[].inputs[].name` | string | yes | `[A-Za-z_][A-Za-z0-9_]*`; unique within the entry | C-33 |
| `ledger[].inputs[].value` | number | yes | Finite | C-33 |
| `ledger[].inputs[].tag` | object (SourceTag) | yes | The value's source | C-30, C-33 |
| `ledger[].inputs[].tag.kind` | source kind | yes | See source tags | C-30 |
| `ledger[].inputs[].tag.ref` | string | yes | Non-empty; its form depends on `kind` | C-30 |
| `ledger[].inputs[].tag.accessed` | string | no | `YYYY-MM-DD`; required for `external` | C-30 |
| `ledger[].inputs[].tag.patch` | string | no | Non-empty, e.g. `0.5.5` | C-30, D-107 |
| `ledger[].inputs[].tag.confidence` | `H`, `M` or `L` | no | Required for `external`, `judgment` and `external-unavailable` | C-30 |
| `prices` | object[] | yes | Dated prices. Re-runs within a run reuse them; the server keeps no price cache | C-31, D-169 |
| `prices[].id` | string | yes | `[A-Za-z0-9_-]+`; unique (a repeat errs at the later entry). What a `price:<id>` claim cites | D-237 |
| `prices[].item` | string | yes | Non-empty. What was priced | C-31 |
| `prices[].query` | any JSON | yes | The trade query used. A rare of `b` or `n` is `{slot, required, target}`, written by D1-build before it is priced: `slot` as `find_upgrades` names it (`Helmet`, `Ring 1`, `Jewel <node id>`), `required` its required affixes, at most 3, each `{affix, min}`, and `target` `{divines, day}` (on `n`, with `reason` when the slot takes more than its share); the pricing step adds the arguments of the call whose price it records (`find_upgrades`', or the over-target `search_trade_items`'). A Distilled Emotion is `{"exchange": "Delirium", "name": "<emotion>"}`. The schema checks none of this | C-31, D-169, D-370, D-372, D-387 |
| `prices[].amount` | number or null | yes | At least 0. Set when `status` is `ok`, null when `unavailable` | D-164 |
| `prices[].currency` | string or null | yes | Non-empty. Set when `status` is `ok`, null when `unavailable` | D-164 |
| `prices[].date` | string | yes | `YYYY-MM-DD`, the day the price was taken | D-169 |
| `prices[].league` | string or null | yes | Equal to the plan's `league` | D-233 |
| `prices[].status` | `ok` or `unavailable` | yes | `unavailable` when trade couldn't be reached (no cookie, rate-limited, down, disabled or offline) | D-164 |
| `prices[].note` | string | no | Non-empty. Required when `unavailable`: the reason, `offline run` in an offline run. On a priced `b` or `n` rare, its fit against the designed item (`fit 85%`), or `over target`. Not build content: `buildSha1` leaves it out (D-386) | C-31, D-233, D-372, D-386 |
| `prices[].listing` | object | no | The listing the price was read from (see items as specs above). Not build content: `buildSha1` leaves it out. Schema version 10 | D-484, D-386 |
| `prices[].listing.corrupted` | boolean | yes | Whether the listing is corrupted | D-484 |
| `prices[].listing.sockets` | integer | yes | At least 0. Its rune sockets | D-484 |
| `prices[].listing.count` | integer | yes | At least 0. The search's total | D-484 |
| `prices[].listing.position` | integer | yes | At least 1, at most `count`. The price's place in the search, the 5th cheapest `5` | D-484 |
| `prices[].spec` | object | no | A `b` or `n` rare's or rare jewel's spec (see items as specs above). Not build content: `buildSha1` leaves it out. Schema version 10 | D-483, D-386 |
| `prices[].spec.base` | string | yes | Non-empty. The base | D-483 |
| `prices[].spec.weights` | object[] | yes | The weights that ranked its affixes: Full DPS 1 and `TotalEHP` 0.5, plus the stats the build needs | D-483 |
| `prices[].spec.weights[].stat` | string | yes | Non-empty. PoB's stat id, as `find_upgrades`' `sort_stats` takes it (`FullDPS`, `TotalEHP`, `Spirit`) | D-483 |
| `prices[].spec.weights[].weight` | number | yes | 0.01 to 1 | D-483 |
| `prices[].spec.weights[].why` | string | no | Non-empty. Why the stat is weighted; on a weight other than `FullDPS` and `TotalEHP` (the run checker holds it) | D-483 |
| `prices[].spec.ranking` | object[] or null | yes | PoB's ranking, its top 4 the base can roll, in PoB's order; null when the loop couldn't rank (offline, no trade tools) | D-483 |
| `prices[].spec.ranking[].affix` | string | yes | Non-empty. The affix as the ranking names it | D-483 |
| `prices[].spec.ranking[].gain` | number | yes | Its gain at the middle roll | D-483 |
| `prices[].spec.ranking[].weight` | number | yes | Its weight per point | D-483 |
| `prices[].spec.mustHaves` | object[] | yes | The 3 or 4 affixes its figures rely on, each at its tier | D-483 |
| `prices[].spec.mustHaves[].affix` | string | yes | Non-empty. The affix | D-483 |
| `prices[].spec.mustHaves[].tradeId` | string | yes | Non-empty. Its trade stat id (`explicit.stat_<n>`) | D-483 |
| `prices[].spec.mustHaves[].tier` | integer | yes | At least 1: the game's tier numbering, 1 the best the base can roll | D-483 |
| `prices[].spec.mustHaves[].min` | number | yes | The tier's lowest roll, the search's minimum | D-483 |
| `prices[].spec.mustHaves[].zeroScored` | `true` | no | On a must-have PoB scores at zero: always required, never lowered or dropped | D-483 |
| `prices[].spec.mustHaves[].why` | string | no | Non-empty. Why a must-have outside PoB's top 4 is one (the run checker holds it) | D-483 |
| `prices[].spec.leftOut` | object[] | yes | Each of PoB's top 4 left out | D-483 |
| `prices[].spec.leftOut[].affix` | string | yes | Non-empty. The affix | D-483 |
| `prices[].spec.leftOut[].why` | string | yes | Non-empty. Why it is left out | D-483 |
| `prices[].spec.searches` | integer | yes | At least 0. The trade searches the loop made for the slot | D-483 |
| `itemSwaps` | object[] | no | The plan's one-item swaps, one slot's item on one or more rungs (see items as specs above). Schema version 10 | D-481 |
| `itemSwaps[].stages` | string[] | yes | At least one. The stages the swap changed, each a stage of the plan (error at `stages[k]`) | D-481 |
| `itemSwaps[].slot` | string | yes | An item slot (as `items.slots[].slot`) or a tree jewel socket, `Jewel <node id>` | D-481 |
| `itemSwaps[].from` | string | yes | Non-empty. The item before: a unique by name, a rare by its base and affixes | D-481 |
| `itemSwaps[].to` | string | yes | Non-empty. The item after, named the same way | D-481 |
| `itemSwaps[].bossBefore` | object | yes | Each changed stage's boss figure before the swap, by stage id (a key not in `stages` errs at it) | D-481 |
| `itemSwaps[].bossAfter` | object | yes | The same after the swap | D-481 |
| `itemSwaps[].reason` | string | yes | Non-empty. Why the swap; a boss figure that fell is explained here | D-481, D-468 |

## Worked example

The two-stage plan below is `tests/fixtures/plans/two-stage/plan.json`, and it validates. It is a Warrior
Titan who rolled Boneshatter, written at schema version 3, which version 4 still accepts: it names no minion
skill. Both stages are campaign stages, so neither has an anoint; a claim's `kind`, an endgame stage's anoint and
a group's minion skill are shown above.

- **Stage `1`** is level 5 at Beira, the first Act 1 quest reward (`q.act-1-clearfell-beira`). Its tree
  spends 4 points from the Warrior's start, one of them on an attribute node set to strength.
- **Stage `2`** is level 14 at Candlemass (`q.act-1-ogham-manor-candlemass`). Its tree contains stage 1's,
  so it needs no `respec`.
- Both stages have the same `items`, so the compiler gives them one item set, `Act 1 gear {1,2}`. Their
  `skills` differ (gem levels and a support gem), and so do their `config` values, so each gets its own.
- The main skill is group 1 in both stages, and `rolledGroup` points at the group holding Boneshatter.
  Each earned entry that is on names its producer and uptime; each scenario entry cites a C1/E1 fact and
  copies its tag, and `enemyIsBoss` is listed in both.
- The claims use every tag kind and every citation form. `ledger:life_gain_pct` cites the one ledger
  entry, which reads both stages' `Life`; `price:rough-greaves-life` cites the `ok` price, beside an
  `unavailable` one whose note gives the reason.

```json
{
  "schemaVersion": 3,
  "roll": { "className": "Warrior", "ascendancy": "Titan", "skill": "Boneshatter" },
  "versions": {
    "pobTag": "v0.23.1",
    "pobCommit": "7d6f530cbdab20389ff8bc6ba97a37ac27f74e41",
    "treeVersion": "0_5",
    "enginePatch": "0.5.4",
    "externalPatch": "0.5.5"
  },
  "league": "Forbidden Rites",
  "stages": [
    {
      "id": "1",
      "loadoutName": "Act 1 Clearfell (L5) {1}",
      "level": 5,
      "progress": "q.act-1-clearfell-beira",
      "tree": {
        "nodes": [3936, 46325, 13397, 33556],
        "ascendancyNodes": [],
        "weaponSetNodes": { "set1": [], "set2": [] },
        "attributeChoices": [{ "node": 13397, "attribute": "strength" }]
      },
      "items": {
        "setTitle": "Act 1 gear",
        "slots": [
          { "slot": "Weapon 1", "text": "Rarity: Normal\nWooden Club" },
          { "slot": "Body Armour", "text": "Rarity: Normal\nRusted Cuirass" },
          { "slot": "Boots", "text": "Rarity: Magic\nHale Rough Greaves\n+12 to maximum Life" },
          { "slot": "Flask 1", "text": "Rarity: Normal\nLesser Life Flask" }
        ],
        "treeJewels": [],
        "toggles": [
          { "slot": "Flask 1", "active": true, "uptime": "drunk when life drops in a fight; active about a third of the time" }
        ],
        "useSecondWeaponSet": false
      },
      "skills": {
        "groups": [
          {
            "label": "Boneshatter",
            "enabled": true,
            "role": "single_target",
            "gems": [
              { "name": "Boneshatter", "level": 1, "quality": 0, "enabled": true },
              { "name": "Rage I", "level": 1, "quality": 0, "enabled": true }
            ]
          },
          {
            "label": "Rolling Slam",
            "enabled": true,
            "role": "clear",
            "gems": [{ "name": "Rolling Slam", "level": 1, "quality": 0, "enabled": true }]
          }
        ],
        "main": { "group": 1, "activeSkill": 1 },
        "rolledGroup": 1
      },
      "config": {
        "earned": [
          {
            "option": "multiplierRage",
            "value": 10,
            "producer": { "kind": "gem", "name": "Rage I" },
            "uptime": "built by Boneshatter hits through Rage I; held during a pack fight, lost between packs"
          },
          { "option": "questAct 1FreythornKing In The Mists", "value": false },
          { "option": "questAct 1Ogham ManorCandlemass", "value": false },
          { "option": "questAct 2Spires of DesharSisters of Garukhan Shrine", "value": false },
          { "option": "questAct 3Azak BogIgnagduk", "value": false },
          { "option": "questAct 3Jiquani's MachinariumBlackjaw", "value": false },
          { "option": "questAct 4Eye of HinekoraSilent Hall", "value": false },
          { "option": "questInterlude 2Khari CrossingMolten Shrine", "value": false },
          { "option": "questInterlude 3Kriar VillageLythara", "value": false }
        ],
        "scenario": [
          {
            "option": "enemyIsBoss",
            "value": "None",
            "source": { "file": "enemies/map-monsters.json", "key": "pob-enemy-is-boss" },
            "tag": { "kind": "pob-data", "ref": "Modules/ConfigOptions.lua:1964", "patch": "0.5.4", "confidence": "H" }
          },
          {
            "option": "resistancePenalty",
            "value": 0,
            "source": { "file": "campaign/limits.json", "key": "resistance-penalty.act1" },
            "tag": { "kind": "pob-data", "ref": "Modules/ConfigOptions.lua:113", "patch": "0.5.4", "confidence": "H" }
          }
        ]
      },
      "claims": [
        {
          "id": "s1-life",
          "text": "Stage 1's maximum life, as PoB computes it at level 5.",
          "source": { "kind": "pob-computed", "ref": "1.Life" }
        },
        {
          "id": "s1-beira",
          "text": "Beira's quest reward is +10% to Cold Resistance.",
          "source": { "kind": "pob-data", "ref": "Data/QuestRewards.lua:7", "patch": "0.5.4" }
        },
        {
          "id": "s1-boneshatter",
          "text": "Boneshatter carries a Titan through the campaign from Act 1.",
          "source": {
            "kind": "external",
            "ref": "https://maxroll.gg/poe2/build-guides/boneshatter-titan-leveling-guide",
            "accessed": "2026-10-07",
            "patch": "0.5.5",
            "confidence": "M"
          }
        },
        {
          "id": "s1-roles",
          "text": "Rolling Slam clears packs; Boneshatter takes rare monsters and bosses.",
          "source": {
            "kind": "judgment",
            "ref": "Rolling Slam's two slams cover an area, while Boneshatter strikes one target",
            "confidence": "M"
          }
        },
        {
          "id": "s1-penalty",
          "text": "Act 1 has no elemental resistance penalty.",
          "source": "data:campaign/limits.json#resistance-penalty.act1"
        }
      ]
    },
    {
      "id": "2",
      "loadoutName": "Act 1 Ogham Manor (L14) {2}",
      "level": 14,
      "progress": "q.act-1-ogham-manor-candlemass",
      "tree": {
        "nodes": [3936, 46325, 13397, 33556, 55473, 39581, 6839, 5710, 43164, 6529, 32416, 53443, 59767],
        "ascendancyNodes": [],
        "weaponSetNodes": { "set1": [], "set2": [] },
        "attributeChoices": [{ "node": 13397, "attribute": "strength" }]
      },
      "items": {
        "setTitle": "Act 1 gear",
        "slots": [
          { "slot": "Weapon 1", "text": "Rarity: Normal\nWooden Club" },
          { "slot": "Body Armour", "text": "Rarity: Normal\nRusted Cuirass" },
          { "slot": "Boots", "text": "Rarity: Magic\nHale Rough Greaves\n+12 to maximum Life" },
          { "slot": "Flask 1", "text": "Rarity: Normal\nLesser Life Flask" }
        ],
        "treeJewels": [],
        "toggles": [
          { "slot": "Flask 1", "active": true, "uptime": "drunk when life drops in a fight; active about a third of the time" }
        ],
        "useSecondWeaponSet": false
      },
      "skills": {
        "groups": [
          {
            "label": "Boneshatter",
            "enabled": true,
            "role": "single_target",
            "gems": [
              { "name": "Boneshatter", "level": 3, "quality": 0, "enabled": true },
              { "name": "Rage I", "level": 1, "quality": 0, "enabled": true },
              { "name": "Brutality I", "level": 1, "quality": 0, "enabled": true }
            ]
          },
          {
            "label": "Rolling Slam",
            "enabled": true,
            "role": "clear",
            "gems": [{ "name": "Rolling Slam", "level": 3, "quality": 0, "enabled": true }]
          }
        ],
        "main": { "group": 1, "activeSkill": 1, "statSet": 1 },
        "rolledGroup": 1
      },
      "config": {
        "earned": [
          {
            "option": "multiplierRage",
            "value": 20,
            "producer": { "kind": "gem", "name": "Rage I" },
            "uptime": "built by Boneshatter hits through Rage I; held during a pack fight, lost between packs"
          },
          { "option": "questAct 2Spires of DesharSisters of Garukhan Shrine", "value": false },
          { "option": "questAct 3Azak BogIgnagduk", "value": false },
          { "option": "questAct 3Jiquani's MachinariumBlackjaw", "value": false },
          { "option": "questAct 4Eye of HinekoraSilent Hall", "value": false },
          { "option": "questInterlude 2Khari CrossingMolten Shrine", "value": false },
          { "option": "questInterlude 3Kriar VillageLythara", "value": false }
        ],
        "scenario": [
          {
            "option": "enemyIsBoss",
            "value": "None",
            "source": { "file": "enemies/map-monsters.json", "key": "pob-enemy-is-boss" },
            "tag": { "kind": "pob-data", "ref": "Modules/ConfigOptions.lua:1964", "patch": "0.5.4", "confidence": "H" }
          },
          {
            "option": "resistancePenalty",
            "value": 0,
            "source": { "file": "campaign/limits.json", "key": "resistance-penalty.act1" },
            "tag": { "kind": "pob-data", "ref": "Modules/ConfigOptions.lua:113", "patch": "0.5.4", "confidence": "H" }
          }
        ]
      },
      "claims": [
        {
          "id": "s2-life-gain",
          "text": "Stage 2 has about N% more maximum life than stage 1.",
          "source": "ledger:life_gain_pct"
        },
        {
          "id": "s2-greaves",
          "text": "Rough Greaves with +10 or more to maximum Life cost about 1 Exalted Orb.",
          "source": "price:rough-greaves-life"
        },
        {
          "id": "s2-candlemass",
          "text": "Candlemass's quest reward is +20 to maximum Life.",
          "source": "data:campaign/progress.json#q.act-1-ogham-manor-candlemass.life"
        },
        {
          "id": "s2-rage",
          "text": "Rage stays near 20 through Ogham Manor's packs.",
          "source": { "kind": "external-unavailable", "ref": "external source unavailable (offline run)", "confidence": "L" }
        }
      ]
    }
  ],
  "ledger": [
    {
      "id": "life_gain_pct",
      "claim": "Stage 2 has about N% more maximum life than stage 1.",
      "formula": "(2.Life − 1.Life) ÷ 1.Life × per_cent",
      "inputs": [
        {
          "name": "per_cent",
          "value": 100,
          "tag": { "kind": "judgment", "ref": "unit conversion: a ratio times 100 is a percentage", "confidence": "H" }
        }
      ]
    }
  ],
  "prices": [
    {
      "id": "rough-greaves-life",
      "item": "Rough Greaves with +10 or more to maximum Life",
      "query": {
        "query": {
          "status": { "option": "online" },
          "type": "Rough Greaves",
          "stats": [{ "type": "and", "filters": [{ "id": "explicit.stat_3299347043", "value": { "min": 10 } }] }]
        },
        "sort": { "price": "asc" }
      },
      "amount": 1,
      "currency": "exalted",
      "date": "2026-10-07",
      "league": "Forbidden Rites",
      "status": "ok"
    },
    {
      "id": "wooden-club",
      "item": "Wooden Club",
      "query": {
        "query": { "status": { "option": "online" }, "type": "Wooden Club" },
        "sort": { "price": "asc" }
      },
      "amount": null,
      "currency": null,
      "date": "2026-10-07",
      "league": "Forbidden Rites",
      "status": "unavailable",
      "note": "trade search unavailable: no session cookie configured"
    }
  ]
}
```

#!/usr/bin/env node
// scripts/retree-fixtures.mjs: move test fixtures' passive trees onto the pin's newest tree.
//
// A pin upgrade that brings a new passive tree (PoB 0.25's 1_0 for PoE2 1.0) leaves the fixture plans and builds on the
// old one: the compile measures on the newest tree, so their node lists no longer connect, and plan_from_build asks the
// tree question for an older build. This script re-paths each fixture's trees onto the newest tree, deterministically
// and idempotently (a second run changes nothing), so the next pin's new tree is one command too.
//
//   node scripts/retree-fixtures.mjs [--check] [--to <version>] <file>...
//
// <file> is a plan (`plan.json`: every stage's `tree`, `versions.treeVersion`) or a PoB build (`.xml`: every `<Spec>`).
// For each tree:
//   - nodes the new tree lacks are dropped (listed);
//   - every kept node is reached again from the class's start (and an ascendancy node from its ascendancy's start) by
//     the fewest connector nodes, as PoB's pathing allows: a path never passes through a start, an ascendancy node of
//     another ascendancy, an image-only node or a choice's option, and a main-tree path never enters an ascendancy;
//     an untagged node's path only through untagged nodes, a weapon set n node's through untagged and set n nodes
//     (PassiveSpec:CanPathThroughAllocMode). The nearest unreached node goes first, ties by the lower id;
//   - each stage is re-pathed on its own (its weapon-set tags may differ from the stage before), but among paths of
//     the same length one through the previous stage's new nodes wins, so a ladder mostly stays one;
//   - a connector attribute node gets the stage's most chosen attribute (strength on a tie or none);
//   - an attribute choice, a weapon-set tag, a jewel socket or a socketed item on a dropped node is dropped (listed).
// It prints one line per tree: nodes kept, dropped, connectors added, and the total.
//
// --check changes nothing and exits 1 when a file would change (a fixture not on the newest tree). The tree data is
// read through the server's own reader (build/services/treeFile.js), so run `pnpm build` first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TREE_DATA = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src', 'TreeData');
const { readTreeRaw, treeVersionsIn } = await import(pathToFileURL(path.join(REPO, 'build', 'services', 'treeFile.js')).href);
const { planSchema } = await import(pathToFileURL(path.join(REPO, 'build', 'plan', 'schema.js')).href);

// ---------------------------------------------------------------------------------------------------
// The tree

/** The tree as this script paths it: id → node, with symmetric edges. */
export function loadTree(version) {
  const raw = readTreeRaw(TREE_DATA, version);
  const nodes = new Map();
  for (const [key, rn] of Object.entries(raw.nodes ?? {})) {
    if (!/^\d+$/.test(key)) continue;
    nodes.set(Number(key), {
      id: Number(key),
      name: rn.name ?? '',
      asc: rn.ascendancyName ?? null,
      classStart: Array.isArray(rn.classesStart) && rn.classesStart.length > 0 ? rn.classesStart.map(String) : null,
      ascStart: rn.isAscendancyStart === true,
      attribute: rn.isAttribute === true,
      // What a trim gives up last: a jewel socket, then a keystone, a notable, and a small passive first.
      rank: rn.isJewelSocket || rn.containJewelSocket ? 3 : rn.isKeystone ? 2 : rn.isNotable ? 1 : 0,
      blocked: rn.isOnlyImage === true || rn.isMultipleChoiceOption === true,
      edges: new Set(),
    });
  }
  for (const [key, rn] of Object.entries(raw.nodes ?? {})) {
    const a = nodes.get(Number(key));
    if (!a) continue;
    for (const c of rn.connections ?? []) {
      const b = nodes.get(Number(typeof c === 'object' && c !== null ? c.id : c));
      if (!b || b === a) continue;
      a.edges.add(b.id);
      b.edges.add(a.id);
    }
  }
  // D-526: a multiple-choice node's options by effect id (0.5's option nodes keep their ids as effect ids), with the
  // class whose start an option opens ("Can Allocate Passive Skills from the <class>'s starting point").
  const options = new Map();
  for (const [key, rn] of Object.entries(raw.nodes ?? {})) {
    if (!rn.isMultipleChoiceVariant) continue;
    for (const o of rn.options ?? []) {
      if (!o || o.effectId == null) continue;
      const opens = (o.stats ?? []).map((l) => /from the (\w+)'s starting point/.exec(String(l))?.[1]).find(Boolean) ?? null;
      options.set(Number(o.effectId), { node: Number(key), option: Number(o.effectId), opens });
    }
  }
  const classes = (raw.classes ?? []).filter(Boolean).map((c) => ({
    name: String(c.name),
    integerId: c.integerId,
    // PoB's ascendClassId is the 1-based index here; a file's ascendancyInternalId is `internalId`.
    ascendancies: (c.ascendancies ?? []).filter(Boolean).map((a) => ({ internalId: a.internalId ?? null, name: String(a.id ?? a.name) })),
  }));
  return { version, nodes, classes, options };
}

const isStart = (n) => n.classStart !== null || n.ascStart;

/** The class's start node id (the node whose classesStart names it). */
function classStartOf(tree, className) {
  for (const n of tree.nodes.values()) if (n.classStart && n.classStart.includes(className)) return n.id;
  throw new Error(`no start for class ${className} in tree ${tree.version}`);
}

/** The ascendancy's start node id, or null for none. */
function ascStartOf(tree, ascendancy) {
  if (!ascendancy) return null;
  for (const n of tree.nodes.values()) if (n.ascStart && n.asc === ascendancy) return n.id;
  throw new Error(`no start for ascendancy ${ascendancy} in tree ${tree.version}`);
}

/**
 * The fewest unallocated nodes joining `target` to the allocated nodes `from` (each allowed as a source), through nodes
 * `through` allows; [] when the target is allocated, null when it can't be reached.
 */
function pathTo(tree, from, target, through, prefer) {
  if (from.has(target)) return [];
  const prev = new Map();
  const queue = [];
  for (const id of [...from].sort((a, b) => a - b)) {
    prev.set(id, null);
    queue.push(id);
  }
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const node = tree.nodes.get(id);
    for (const next of [...node.edges].sort((a, b) => (prefer.has(b) - prefer.has(a)) || a - b)) {
      if (prev.has(next)) continue;
      const n = tree.nodes.get(next);
      if (!through(node, n, next === target)) continue;
      prev.set(next, id);
      if (next === target) {
        const out = [];
        for (let at = target; at !== null && !from.has(at); at = prev.get(at)) out.unshift(at);
        return out;
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * The fewest unallocated nodes joining the allocated nodes `from` to the nearest main-tree jewel socket not in `taken`,
 * through nodes `through` allows: { id, path }, or null when none can be reached.
 */
function nearestSocket(tree, from, through, prefer, taken) {
  const prev = new Map();
  const queue = [];
  for (const id of [...from].sort((a, b) => a - b)) {
    prev.set(id, null);
    queue.push(id);
  }
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const node = tree.nodes.get(id);
    for (const next of [...node.edges].sort((a, b) => (prefer.has(b) - prefer.has(a)) || a - b)) {
      if (prev.has(next)) continue;
      const n = tree.nodes.get(next);
      const socket = n.rank === 3 && n.asc === null && !taken.has(next);
      if (!through(node, n, socket)) continue;
      prev.set(next, id);
      if (socket) {
        const out = [];
        for (let at = next; at !== null && !from.has(at); at = prev.get(at)) out.unshift(at);
        return { id: next, path: out };
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * One tree re-pathed: `want` (main and ascendancy nodes, starts left out), `tags` (node → 1|2), `prefer` (nodes a
 * path of equal length goes through first, the previous stage's), on `tree` for `className`/`ascendancy`. Returns the
 * new allocation (starts left out), the tags, the dropped and the added nodes (those not in `want`).
 */
export function repath(tree, { className, ascendancy, want, tags = new Map(), prefer = new Set(), avoid = new Set(), variants = [], sockets = new Set(), relocate = new Map(), moving = true }) {
  const start = classStartOf(tree, className);
  const ascStart = ascStartOf(tree, ascendancy);
  const starts = new Set([start, ...(ascStart !== null ? [ascStart] : [])]);
  const dropped = [];
  const kept = [];
  // D-526: an old option node (0.5's 12795, Path of the Sorceress) is now an option of a multiple-choice node: the node
  // goes in its place with that choice. An option that opens another class's start makes it a start of the tree.
  const choices = new Map(variants.map((v) => [v.node, v.option]));
  want = want.flatMap((id) => {
    const o = !tree.nodes.has(id) ? tree.options.get(id) : undefined;
    if (!o || tree.nodes.get(o.node)?.asc !== ascendancy) return [id];
    choices.set(o.node, o.option);
    return want.includes(o.node) ? [] : [o.node];
  });
  for (const [node, option] of choices) {
    const opens = tree.options.get(option)?.opens;
    if (opens && opens !== className && want.includes(node)) starts.add(classStartOf(tree, opens));
  }
  // A socket that holds a jewel stays (`sockets`, by the old ids): where an earlier stage moved its jewel (`relocate`,
  // old id → new, shared across a file's stages), the jewel's new socket; otherwise it's placed, or, when a nearer free
  // socket joins the tree for fewer points (or the old one isn't a socket any more), that one, and `relocate` records it.
  const origin = new Map();
  want = want.map((id) => {
    const to = relocate.get(id) ?? id;
    if (sockets.has(id)) origin.set(to, id);
    return to;
  });
  const pinned = new Set(origin.keys());
  const relocated = [];
  for (const id of want) {
    const n = tree.nodes.get(id);
    if (pinned.has(id) && !relocate.has(origin.get(id))) kept.push(id);
    else if (!n || isStart(n) || (n.asc !== null && n.asc !== ascendancy)) dropped.push(id);
    else kept.push(id);
  }
  const placed = new Set();
  const tagOf = new Map([...tags].filter(([id]) => kept.includes(id)));
  const added = [];
  // The points the old tree spent, per kind (main tree untagged, weapon set 1, weapon set 2, ascendancy): the new tree
  // spends no more of any, so the stage's passive-points check reads as before. A target that doesn't fit is dropped.
  const kind = (id) => (tree.nodes.get(id)?.asc ? 'asc' : `set${tags.get(id) ?? tagOf.get(id) ?? 0}`);
  const budget = new Map();
  for (const id of want) if (tree.nodes.has(id) ? !isStart(tree.nodes.get(id)) : true) budget.set(kind(id), (budget.get(kind(id)) ?? 0) + 1);
  const spent = new Map();
  const overBudget = [];
  // Untagged nodes first, then set 1's, then set 2's: a node of a set may lean on the untagged tree, never the reverse.
  for (const set of [0, 1, 2]) {
    const targets = kept.filter((id) => (tagOf.get(id) ?? 0) === set && !placed.has(id));
    const sources = () => new Set([...starts, ...[...placed].filter((id) => [0, set].includes(tagOf.get(id) ?? 0))]);
    const through = (from, to, isTarget) => {
      if (isStart(to)) return false;
      if (!isTarget && (to.blocked || avoid.has(to.id))) return false;
      // A node of another weapon set (placed, or one the tree tags and places later) is no way through.
      if (![0, set].includes(tagOf.get(to.id) ?? 0)) return false;
      // Main tree and ascendancy apart: a class start leads into the main tree, an ascendancy start into its own.
      if (from.ascStart || from.asc !== null) return to.asc === ascendancy && ascendancy !== null;
      return to.asc === null;
    };
    const left = new Set(targets);
    const kindIn = (id) => (tree.nodes.get(id)?.asc ? 'asc' : `set${set}`);
    while (left.size > 0) {
      const from = sources();
      const paths = [];
      for (const id of [...left].sort((a, b) => a - b)) {
        const n = tree.nodes.get(id);
        const p = n && n.rank === 3 || !pinned.has(id) ? pathTo(tree, from, id, through, prefer) : null;
        // A socket an earlier stage fixed moves again only when this stage can't reach it.
        if (pinned.has(id) && (!relocate.has(origin.get(id)) || p === null)) {
          const taken = new Set([...placed, ...pinned].filter((x) => x !== id));
          const near = nearestSocket(tree, from, through, prefer, taken);
          // Only a move onto a new tree picks the nearer socket; on its own tree a file moves a jewel only off a socket
          // it can't reach, so a second run changes nothing.
          if (near && near.id !== id && (p === null || (moving && near.path.length < p.length))) {
            const old = origin.get(id);
            relocate.set(old, near.id);
            relocated.push([old, near.id]);
            pinned.delete(id);
            pinned.add(near.id);
            origin.delete(id);
            origin.set(near.id, old);
            kept.splice(kept.indexOf(id), 1, near.id);
            left.delete(id);
            left.add(near.id);
            paths.push({ id: near.id, path: near.path });
            continue;
          }
          if (p !== null) relocate.set(origin.get(id), id);
        }
        if (p === null) {
          dropped.push(id);
          left.delete(id);
        } else {
          paths.push({ id, path: p });
        }
      }
      if (paths.length === 0) break;
      paths.sort((a, b) => a.path.length - b.path.length || a.id - b.id);
      const best = paths[0];
      for (const id of best.path) {
        if (!placed.has(id)) {
          placed.add(id);
          if (set !== 0) tagOf.set(id, set);
          spent.set(kindIn(id), (spent.get(kindIn(id)) ?? 0) + 1);
          if (!kept.includes(id)) added.push(id);
        }
      }
      left.delete(best.id);
    }
  }
  // Trim to the budget: while a kind spends more than before, drop its leaf (a placed node with one placed neighbour or
  // start) of the lowest rank, a connector before a target, the highest id first.
  for (;;) {
    const over = [...spent].filter(([k, n]) => n > (budget.get(k) ?? 0)).map(([k]) => k);
    if (over.length === 0) break;
    const kindOf = (id) => (tree.nodes.get(id).asc ? 'asc' : `set${tagOf.get(id) ?? 0}`);
    // A socket holding a jewel is never trimmed; a node the previous stage held goes last, so no stage respecs it.
    const leaves = [...placed].filter((id) => over.includes(kindOf(id)) && !pinned.has(id)
      && [...tree.nodes.get(id).edges].filter((e) => placed.has(e) || starts.has(e)).length <= 1);
    if (leaves.length === 0) break;
    leaves.sort((a, b) => (prefer.has(a) ? 1 : 0) - (prefer.has(b) ? 1 : 0)
      || tree.nodes.get(a).rank - tree.nodes.get(b).rank
      || (kept.includes(a) ? 1 : 0) - (kept.includes(b) ? 1 : 0) || b - a);
    const id = leaves[0];
    placed.delete(id);
    spent.set(kindOf(id), spent.get(kindOf(id)) - 1);
    if (kept.includes(id)) overBudget.push(id);
    else added.splice(added.indexOf(id), 1);
  }
  const variantChoices = [...choices].filter(([node]) => placed.has(node)).sort(([a], [b]) => a - b).map(([node, option]) => ({ node, option }));
  return { nodes: [...placed], tags: tagOf, dropped: dropped.sort((a, b) => a - b), overBudget: overBudget.sort((a, b) => a - b), added, variantChoices, relocated };
}

// ---------------------------------------------------------------------------------------------------
// Plans

const ATTRIBUTES = ['strength', 'dexterity', 'intelligence'];

function mostChosen(choices) {
  const count = new Map(ATTRIBUTES.map((a) => [a, 0]));
  for (const c of choices) if (count.has(c.attribute)) count.set(c.attribute, count.get(c.attribute) + 1);
  return ATTRIBUTES.reduce((best, a) => (count.get(a) > count.get(best) ? a : best), 'strength');
}

function retreePlan(plan, tree, log) {
  const { className, ascendancy } = plan.roll ?? {};
  let previous = null;
  const relocate = new Map();
  const moving = plan.versions?.treeVersion !== tree.version;
  for (const stage of plan.stages ?? []) {
    const t = stage.tree;
    if (!t || !Array.isArray(t.nodes)) continue;
    const before = { nodes: [...t.nodes], asc: [...(t.ascendancyNodes ?? [])] };
    const tags = new Map();
    for (const [key, set] of [['set1', 1], ['set2', 2]]) for (const id of t.weaponSetNodes?.[key] ?? []) tags.set(id, set);
    const want = [...t.nodes, ...(t.ascendancyNodes ?? [])];
    // A plan's excluded nodes (D-490) are never a connector.
    const avoid = new Set((t.exclude ?? []).flatMap((e) => e.nodes ?? []));
    const sockets = new Set((stage.items?.treeJewels ?? []).map((j) => j.node));
    const r = repath(tree, { className, ascendancy: ascendancy || null, want, tags, prefer: new Set(previous?.now ?? []), avoid, variants: t.variantChoices ?? [], sockets, relocate, moving });
    for (const j of stage.items?.treeJewels ?? []) if (relocate.has(j.node)) j.node = relocate.get(j.node);
    if (Array.isArray(t.needs)) for (const need of t.needs) if (Array.isArray(need.nodes)) need.nodes = need.nodes.map((id) => relocate.get(id) ?? id);
    if (r.variantChoices.length || t.variantChoices) t.variantChoices = r.variantChoices;
    const isAsc = (id) => tree.nodes.get(id)?.asc !== null;
    const order = (ids, old) => [...old.filter((id) => ids.includes(id)), ...ids.filter((id) => !old.includes(id)).sort((a, b) => a - b)];
    t.nodes = order(r.nodes.filter((id) => !isAsc(id)), before.nodes);
    if (Array.isArray(t.ascendancyNodes)) t.ascendancyNodes = order(r.nodes.filter(isAsc), before.asc);
    if (t.weaponSetNodes) {
      t.weaponSetNodes.set1 = order(r.nodes.filter((id) => r.tags.get(id) === 1), t.weaponSetNodes.set1 ?? []);
      t.weaponSetNodes.set2 = order(r.nodes.filter((id) => r.tags.get(id) === 2), t.weaponSetNodes.set2 ?? []);
    }
    const lost = [];
    const allNow = new Set(r.nodes);
    // A need keeps only nodes the tree still allocates (D-418); one left with none goes. An exclude list keeps only
    // nodes the new tree has.
    if (Array.isArray(t.needs)) {
      t.needs = t.needs.flatMap((need) => {
        const nodes = (need.nodes ?? []).filter((id) => allNow.has(id));
        if (nodes.length < (need.nodes ?? []).length) lost.push(...need.nodes.filter((id) => !allNow.has(id)).map((id) => `need ${id}`));
        return nodes.length || !(need.nodes ?? []).length ? [{ ...need, nodes }] : [];
      });
    }
    if (Array.isArray(t.exclude)) {
      for (const e of t.exclude) if (Array.isArray(e.nodes)) e.nodes = e.nodes.filter((id) => tree.nodes.has(id) && !allNow.has(id));
    }
    if (Array.isArray(t.attributeChoices)) {
      const all = new Set(r.nodes);
      const kept = t.attributeChoices.filter((c) => all.has(c.node) && tree.nodes.get(c.node)?.attribute);
      lost.push(...t.attributeChoices.filter((c) => !kept.includes(c)).map((c) => `attribute ${c.node}`));
      const fill = mostChosen(t.attributeChoices);
      const chosen = new Set(kept.map((c) => c.node));
      // A connector the previous stage placed keeps its choice there; any other takes the stage's most chosen.
      const before = new Map((previous?.choices ?? []).map((c) => [c.node, c.attribute]));
      for (const id of t.nodes) if (tree.nodes.get(id)?.attribute && !chosen.has(id)) kept.push({ node: id, attribute: before.get(id) ?? fill });
      t.attributeChoices = kept;
    }
    const all = new Set(r.nodes);
    for (const key of ['treeJewels']) {
      const list = stage.items?.[key];
      if (!Array.isArray(list)) continue;
      const keep = list.filter((j) => all.has(j.node));
      lost.push(...list.filter((j) => !keep.includes(j)).map((j) => `jewel ${j.node}`));
      stage.items[key] = keep;
    }
    log(`stage ${stage.id}: ${want.length} → ${r.nodes.length} nodes, dropped [${r.dropped.join(',')}]${r.overBudget.length ? `, over budget [${r.overBudget.join(',')}]` : ''}, added [${r.added.join(',')}]${r.relocated.length ? `, jewel moved ${r.relocated.map(([a, b]) => `${a}→${b}`).join(', ')}` : ''}${lost.length ? `, lost ${lost.join(', ')}` : ''}`);
    previous = { now: r.nodes, choices: t.attributeChoices ?? [] };
  }
  if (plan.versions) plan.versions.treeVersion = tree.version;
  return plan;
}

// ---------------------------------------------------------------------------------------------------
// Builds

const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : null;
};
const setAttr = (tag, name, value) => tag.replace(new RegExp(`(\\s${name}=")[^"]*(")`), `$1${value}$2`);
const ids = (s) => (s ?? '').split(',').map((x) => x.trim()).filter((x) => /^\d+$/.test(x)).map(Number);

function retreeBuild(xml, tree, log) {
  const relocate = new Map();
  return xml.replace(/<Spec\b[^>]*?(\/>|>[\s\S]*?<\/Spec>)/g, (spec) => {
    const open = /^<Spec\b[^>]*>/.exec(spec)[0];
    if (attr(open, 'treeVersion') === tree.version && !process.env.RETREE_FORCE) return spec;
    // As PassiveSpec:Load reads them: classInternalId (else the classId) is the class's integerId; ascendancyInternalId
    // (else the ascendClassId, a 1-based index into its ascendancies) the ascendancy.
    const classId = Number(attr(open, 'classInternalId') ?? attr(open, 'classId'));
    const cls = tree.classes.find((c) => c.integerId === classId);
    if (!cls) throw new Error(`no class with integerId ${classId} in tree ${tree.version}`);
    const ascInternal = attr(open, 'ascendancyInternalId');
    const ascIndex = Number(attr(open, 'ascendClassId') ?? 0);
    const ascEntry = ascInternal !== null
      ? (ascInternal === '' ? null : cls.ascendancies.find((a) => a.internalId === ascInternal))
      : (ascIndex > 0 ? cls.ascendancies[ascIndex - 1] : null);
    if (ascEntry === undefined) throw new Error(`no ascendancy ${ascInternal ?? ascIndex} for ${cls.name} in tree ${tree.version}`);
    const asc = ascEntry ? ascEntry.name : null;
    const all = ids(attr(open, 'nodes'));
    const tags = new Map();
    for (const [el, set] of [['WeaponSet1', 1], ['WeaponSet2', 2]]) {
      const m = new RegExp(`<${el}\\b[^>]*nodes="([^"]*)"`).exec(spec);
      for (const id of ids(m?.[1])) tags.set(id, set);
    }
    const want = all.filter((id) => !(tree.nodes.get(id) && isStart(tree.nodes.get(id))));
    const sockets = new Set([...spec.matchAll(/<Socket\b[^>]*\/>/g)].filter((m) => !/itemId="0"/.test(m[0]))
      .map((m) => Number(attr(m[0], 'nodeId'))));
    const r = repath(tree, { className: cls.name, ascendancy: asc, want, tags, sockets, relocate });
    const startIds = all.filter((id) => tree.nodes.get(id) && isStart(tree.nodes.get(id)));
    const order = [...all.filter((id) => startIds.includes(id) || r.nodes.includes(id)), ...r.nodes.filter((id) => !all.includes(id))];
    let out = setAttr(setAttr(open, 'nodes', order.join(',')), 'treeVersion', tree.version) + spec.slice(open.length);
    const keepIds = new Set(order);
    for (const [el, set] of [['WeaponSet1', 1], ['WeaponSet2', 2]]) {
      out = out.replace(new RegExp(`(<${el}\\b[^>]*nodes=")[^"]*(")`), (_, a, b) => a + order.filter((id) => r.tags.get(id) === set).join(',') + b);
    }
    const lost = [];
    out = out.replace(/<AttributeOverride\b[^>]*\/>/g, (tag) => {
      let t = tag;
      for (const k of ['strNodes', 'dexNodes', 'intNodes']) {
        const v = ids(attr(t, k));
        if (attr(t, k) === null) continue;
        lost.push(...v.filter((id) => !keepIds.has(id)).map((id) => `attribute ${id}`));
        t = setAttr(t, k, v.filter((id) => keepIds.has(id)).join(','));
      }
      return t;
    });
    // D-526: a choice the old option nodes became, as PoB saves it; the old ones not on the new tree go.
    out = out.replace(/\s*<VariantOverride\b[^>]*\/>/g, (tag) => (keepIds.has(Number(attr(tag, 'nodeId'))) ? tag : ''));
    for (const v of r.variantChoices) {
      if (new RegExp(`<VariantOverride\\b[^>]*nodeId="${v.node}"`).test(out)) continue;
      const line = `<VariantOverride nodeId="${v.node}" effectId="${v.option}"/>`;
      if (/<\/Overrides>/.test(out)) out = out.replace(/(\s*)<\/Overrides>/, (m, ws) => `${ws}\t${line}${m}`);
      else if (/<Overrides\/>/.test(out)) out = out.replace(/<Overrides\/>/, `<Overrides>${line}</Overrides>`);
      else lost.push(`variant ${v.node} (no <Overrides> to write it in)`);
    }
    out = out.replace(/<Socket\b[^>]*\/>/g, (tag) => {
      const id = Number(attr(tag, 'nodeId'));
      return relocate.has(id) && !/itemId="0"/.test(tag) ? setAttr(tag, 'nodeId', String(relocate.get(id))) : tag;
    });
    out = out.replace(/\s*<Socket\b[^>]*nodeId="(\d+)"[^>]*\/>/g, (tag, id) => {
      if (keepIds.has(Number(id))) return tag;
      lost.push(`socket ${id}`);
      return '';
    });
    log(`spec "${attr(open, 'title') ?? ''}": ${want.length} → ${r.nodes.length} nodes, dropped [${r.dropped.join(',')}]${r.overBudget.length ? `, over budget [${r.overBudget.join(',')}]` : ''}, added [${r.added.join(',')}]${r.relocated.length ? `, jewel moved ${r.relocated.map(([a, b]) => `${a}→${b}`).join(', ')}` : ''}${lost.length ? `, lost ${lost.join(', ')}` : ''}`);
    return out;
  });
}

// ---------------------------------------------------------------------------------------------------
// Writing a plan back in its own layout

/** The JSON text's value at `i` with its span: { start, end, kind, props: [{key, start, value}] | items: [...] }. */
function spanOf(text, i) {
  const ws = () => { while (/\s/.test(text[i])) i++; };
  const value = () => {
    ws();
    const start = i;
    const c = text[i];
    if (c === '{' || c === '[') {
      const kind = c === '{' ? 'object' : 'array';
      const list = [];
      i++;
      ws();
      if (text[i] === (kind === 'object' ? '}' : ']')) {
        i++;
      } else {
        for (;;) {
          ws();
          if (kind === 'object') {
            const keyStart = i;
            const key = JSON.parse(text.slice(i, (i = stringEnd(text, i))));
            ws();
            i++; // ':'
            list.push({ key, start: keyStart, value: value() });
          } else {
            list.push(value());
          }
          ws();
          if (text[i++] !== ',') break;
        }
      }
      return kind === 'object' ? { start, end: i, kind, props: list } : { start, end: i, kind, items: list };
    }
    if (c === '"') i = stringEnd(text, i);
    else while (i < text.length && !/[\s,\]}]/.test(text[i])) i++;
    return { start, end: i, kind: 'scalar' };
  };
  return value();
}

function stringEnd(text, i) {
  for (i++; text[i] !== '"'; i++) if (text[i] === '\\') i++;
  return i + 1;
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The leading whitespace of the line `at` is on. */
const indentAt = (text, at) => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))[0];

/**
 * `value` written in the layout `span` had: on one line when it was; else the old entries that stay keep their lines
 * (less the entries gone), and the new ones follow, numbers 16 to a line, anything else one to a line. `value` holds the
 * old entries that stay first, in their order, then the new ones (as the retree writes its lists).
 */
function layout(text, span, old, value) {
  const oneLine = !text.slice(span.start, span.end).includes('\n');
  const inline = (v) => (Array.isArray(v) ? `[${v.map(inline).join(', ')}]`
    : v !== null && typeof v === 'object' ? (Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}')
    : JSON.stringify(v));
  if (oneLine || !Array.isArray(value) || value.length === 0 || span.kind !== 'array') return inline(value);
  const pad = indentAt(text, span.start);
  const inner = span.items.length ? indentAt(text, span.items[0].start) : `${pad}  `;
  const lineOf = (at) => text.slice(0, at).split('\n').length;
  const left = value.map((v) => JSON.stringify(v));
  const take = (key) => {
    const k = left.indexOf(key);
    if (k < 0) return false;
    left[k] = null;
    return true;
  };
  const lines = [];
  let line = null;
  span.items.forEach((item, k) => {
    const n = lineOf(item.start);
    if (n !== line) {
      lines.push([]);
      line = n;
    }
    if (take(JSON.stringify(old[k]))) lines[lines.length - 1].push(text.slice(item.start, item.end));
  });
  const added = value.filter((_, k) => left[k] !== null);
  // The kept entries must come first, in their order; otherwise (an entry changed in place) one entry to a line.
  const keptCount = value.length - added.length;
  if (value.slice(keptCount).some((v, k) => left[keptCount + k] === null)) {
    return `[\n${value.map((v) => inner + inline(v)).join(',\n')}\n${pad}]`;
  }
  const width = added.every((v) => typeof v === 'number') ? 16 : 1;
  for (let k = 0; k < added.length; k += width) lines.push(added.slice(k, k + width).map(inline));
  return `[\n${lines.filter((l) => l.length).map((l) => inner + l.join(', ')).join(',\n')}\n${pad}]`;
}

/** The plan text with only what `updated` changed rewritten, each in the layout it had. */
export function patchJson(text, updated) {
  // A file JSON.stringify wrote (one entry to a line) is written the same way again.
  const indent = /^\{\r?\n([ \t]+)/.exec(text)?.[1];
  const eol = text.endsWith('\n') ? '\n' : '';
  if (indent !== undefined && JSON.stringify(JSON.parse(text), null, indent) + eol === text) {
    return JSON.stringify(updated, null, indent) + eol;
  }
  const edits = [];
  const walk = (span, old, now) => {
    if (sameJson(old, now)) return;
    if (span.kind === 'object' && now !== null && typeof now === 'object' && !Array.isArray(now)) {
      const props = span.props;
      props.forEach((p, k) => {
        if (!(p.key in now)) {
          // A property gone: from its key to its value's end, with the comma before it (or after, the first).
          const from = k > 0 ? props[k - 1].value.end : p.start;
          const to = k > 0 ? p.value.end : (props[k + 1]?.start ?? p.value.end);
          edits.push({ start: from, end: to, text: '' });
        } else {
          walk(p.value, old[p.key], now[p.key]);
        }
      });
      // A new key goes after the last one, on a line of its own when the object has them.
      const added = Object.keys(now).filter((key) => !props.some((p) => p.key === key));
      if (added.length) {
        const last = props[props.length - 1];
        const multi = text.slice(span.start, span.end).includes('\n');
        const pad = last ? indentAt(text, last.start) : '';
        const inline = (v) => layout(text, { start: 0, end: 0, kind: 'scalar' }, undefined, v);
        const body = added.map((key) => `${JSON.stringify(key)}: ${inline(now[key])}`);
        const at = last ? last.value.end : span.start + 1;
        edits.push({ start: at, end: at, text: (last ? ',' : '') + body.map((b) => (multi ? `\n${pad}${b}` : ` ${b}`)).join(',') });
      }
      return;
    }
    // A list of the same length whose entries aren't all numbers (the stages, a slot list): entry by entry.
    if (span.kind === 'array' && Array.isArray(now) && now.length === span.items.length && !now.every((x) => typeof x === 'number')) {
      span.items.forEach((item, k) => walk(item, old[k], now[k]));
      return;
    }
    edits.push({ start: span.start, end: span.end, text: layout(text, span, old, now) });
  };
  walk(spanOf(text, 0), JSON.parse(text), updated);
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  if (!sameJson(JSON.parse(out), updated)) throw new Error('patchJson: the patched text does not read back as the plan');
  return out;
}

// ---------------------------------------------------------------------------------------------------
// The command

function main(argv) {
  const check = argv.includes('--check');
  const toAt = argv.indexOf('--to');
  const version = toAt >= 0 ? argv[toAt + 1] : treeVersionsIn(TREE_DATA).pop();
  const files = argv.filter((a, i) => !a.startsWith('--') && !(toAt >= 0 && i === toAt + 1));
  if (files.length === 0) {
    console.error('usage: node scripts/retree-fixtures.mjs [--check] [--to <version>] <plan.json|build.xml>...');
    return 2;
  }
  const tree = loadTree(version);
  let changed = 0;
  let invalid = 0;
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const lines = [];
    const log = (l) => lines.push(`  ${l}`);
    let out;
    if (file.endsWith('.json')) {
      const plan = retreePlan(JSON.parse(text), tree, log);
      // The plan must still read as one (the server's own schema): a need or a list left wrong is named here.
      const parsed = planSchema.safeParse(plan);
      if (!parsed.success) {
        invalid++;
        for (const i of parsed.error.issues.slice(0, 10)) log(`INVALID ${i.path.join('.')}: ${i.message}`);
      }
      out = patchJson(text, plan);
    } else {
      out = retreeBuild(text, tree, log);
    }
    const differs = out !== text;
    if (differs) changed++;
    console.log(`${differs ? (check ? 'would change' : 'changed') : 'unchanged'} ${path.relative(REPO, path.resolve(file))}`);
    for (const l of lines) console.log(l);
    if (differs && !check) fs.writeFileSync(file, out);
  }
  return invalid > 0 || (check && changed > 0) ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));

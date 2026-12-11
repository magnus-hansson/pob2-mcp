import type { PoBLuaApiClient } from "../pobLuaBridge.js";
import type { EngineCallContext, LoadedBuild } from "../engine/session.js";
import type { BuildFileWriter } from "../services/buildFileWriter.js";
import type { TreeService } from "../services/treeService.js";
import type { SpecSummary, StatsBreakdown } from "../engine/schemas.js";
import { handleGetBuildIssues } from "./buildGoalsHandlers.js";
import { renderIssueLines } from "../advice/report.js";
import path from "path";
import { wrapHandler } from "../utils/errorHandling.js";
import { dropModRangeCopies, resolveBuildXml } from "../utils/buildCode.js";

export interface LuaHandlerContext {
  pobDirectory: string;
  /** deps.fetch (C-7): import_build's share-site fetch goes through it. */
  fetch: typeof globalThis.fetch;
  getLuaClient: () => PoBLuaApiClient | null;
  ensureLuaClient: () => Promise<void>;
  /** The running engine call's context (C-3): every load and lua_stop go through it. */
  engine: () => EngineCallContext;
  /** The build the engine holds (C-3 `loaded`). */
  loadedBuild: () => LoadedBuild | null;
  /** C-17: every write into the builds folder goes through it. */
  buildFileWriter: Pick<BuildFileWriter, 'writeBuildFile' | 'checkBuildFile'>;
}

/** `Build: <displayName>`, plus the relative path when the build came from a file (AC-E22). */
export function formatLoadedBuild(loaded: LoadedBuild | null): string {
  if (!loaded) return 'Build: (no engine running)';
  return `Build: ${loaded.displayName}${loaded.path ? ` (${loaded.path})` : ''}`;
}

export async function handleLuaStart(context: LuaHandlerContext) {
  return wrapHandler('start Lua bridge', async () => {
    await context.ensureLuaClient();

    return {
      content: [
        {
          type: "text" as const,
          text: `PoB Lua Bridge started successfully.\n\nThe PoB calculation engine is now ready to load builds and compute stats.`,
        },
      ],
    };
  });
}

export async function handleLuaStop(context: LuaHandlerContext) {
  return wrapHandler('stop Lua bridge', async () => {
    // Rule L (C-3): the session stops the engine and clears the loaded build; dirty work is named.
    const { discardedFrom } = await context.engine().stopEngine();
    let text = "PoB Lua Bridge stopped successfully.";
    if (discardedFrom) text += `\nDiscarded unsaved changes from \`${discardedFrom}\`.`;

    return {
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    };
  });
}

export async function handleLuaNewBuild(context: LuaHandlerContext, className?: string, ascendancy?: string) {
  return wrapHandler('create new build', async () => {
    // The engine picks the class and ascendancy as PoB's dropdowns do; an unknown name fails before
    // the engine's build changes.
    await context.engine().newBuild({
      ...(className ? { className } : {}),
      ...(ascendancy ? { ascendancy } : {}),
    });

    // Report the engine's own class names, not the caller's spelling.
    const info = await context.getLuaClient()?.getBuildInfo().catch(() => null);
    const engineClass = info?.className
      ? ` (${info.className}${info.ascendClassName && info.ascendClassName !== 'None' ? ` / ${info.ascendClassName}` : ''})`
      : '';
    return {
      content: [
        {
          type: "text" as const,
          text: `✅ New empty build created${engineClass}.\n${formatLoadedBuild(context.loadedBuild())}`,
        },
      ],
    };
  });
}

/**
 * `lua_save_build` (C-17, D-60): the engine's current build (`export_build_xml`, root
 * `<PathOfBuilding2>`) written through the build-file writer as `kind: 'engine'`: `overwrite` to replace
 * a file (a backup is kept), the changed-on-disk guard, and `noteSaved`, which re-points the loaded build
 * on a save under a new name (Save As, D-51d).
 */
export async function handleLuaSaveBuild(context: LuaHandlerContext, buildName: string, overwrite?: boolean) {
  return wrapHandler('save build', async () => {
    if (!buildName || !buildName.trim()) {
      throw new Error('build_name is required');
    }

    const engine = context.engine();
    const xml = await engine.client.exportBuildXml();
    if (typeof xml !== 'string' || !/^\s*(<\?xml[^>]*\?>\s*)?<PathOfBuilding2[\s>/]/.test(xml)) {
      throw new Error('the engine did not export a PathOfBuilding2 build, so nothing was written');
    }
    const result = await context.buildFileWriter.writeBuildFile({
      name: buildName,
      bytes: xml,
      overwrite: overwrite === true,
      kind: 'engine',
      ctx: engine,
    });

    return {
      content: [
        {
          type: "text" as const,
          text: [
            ...result.notices,
            `✅ ${result.message}`,
            'File-based tools can now use this build.',
            formatLoadedBuild(context.loadedBuild()),
          ].join('\n'),
        },
      ],
    };
  });
}

export async function handleLuaLoadBuild(
  context: LuaHandlerContext,
  buildName?: string,
  buildXml?: string,
  name?: string
) {
  return wrapHandler('load build', async () => {
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    // Loads go through the session (C-3), which records the canonical path (D-52) and fingerprint.
    let loaded: LoadedBuild;
    if (buildName) {
      loaded = await context.engine().loadFile(buildName);
    } else if (buildXml) {
      loaded = await context.engine().loadXml(buildXml, { displayName: name?.trim() || 'Imported build' });
    } else {
      throw new Error('Either build_name or build_xml must be provided');
    }
    name = loaded.displayName;

    // Check for multiple specs / item sets and inform the user (sequential — bridge is single-request)
    const extraLines: string[] = [];
    try {
      const specsResult = await luaClient.listSpecs();
      const itemSetsResult = await luaClient.listItemSets();
      if (specsResult?.specs?.length > 1) {
        extraLines.push('');
        extraLines.push(`📋 This build has ${specsResult.specs.length} passive tree specs:`);
        const maxPoints = Math.max(...specsResult.specs.map((s) => s.pointsUsed));
        for (const s of specsResult.specs) {
          const isEndgame = s.pointsUsed === maxPoints && !s.active ? ' ← likely endgame' : '';
          extraLines.push(`  ${s.active ? '▶' : ' '} ${formatSpecSummary(s)}${isEndgame}`);
        }
        // Warn if active spec is not the one with the most points spent
        const activeSpec = specsResult.specs.find((s) => s.active);
        if (activeSpec && activeSpec.pointsUsed < maxPoints) {
          const endgameSpec = specsResult.specs.find((s) => s.pointsUsed === maxPoints);
          extraLines.push(`⚠️  Active spec is a leveling tree (${activeSpec.pointsUsed} points). For endgame analysis, run: select_spec(${endgameSpec?.index})`);
        }
        extraLines.push('Use select_spec to switch specs.');
      }
      if (itemSetsResult?.itemSets?.length > 1) {
        extraLines.push('');
        extraLines.push(`🎒 This build has ${itemSetsResult.itemSets.length} item sets:`);
        for (const s of itemSetsResult.itemSets) {
          extraLines.push(`  ${s.active ? '▶' : ' '} [${s.id}] ${s.title}`);
        }
        extraLines.push('Use select_item_set to switch item sets.');
      }
    } catch {
      // Non-fatal: spec/item set info is advisory only
    }
    const extra = extraLines.length > 0 ? '\n' + extraLines.join('\n') : '';

    // Auto-context: fetch stats + top issues after successful load (sequential — bridge is single-request)
    const summaryLines: string[] = [];
    try {
      const info = await luaClient.getBuildInfo().catch(() => null);
      if (info) {
        summaryLines.push(`**${info.name || name}** | Level ${info.level} ${info.className ?? ''}${info.ascendClassName ? ` (${info.ascendClassName})` : ''}`);
      }

      const s = await luaClient.getStats(['Life', 'TotalDPS', 'CombinedDPS', 'MinionTotalDPS',
        'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'TotalEHP']).catch(() => null);
      if (s) {
        const dps = Number(s.CombinedDPS || s.TotalDPS || s.MinionTotalDPS || 0);
        const dpsLabel = (s.MinionTotalDPS && !s.TotalDPS) ? 'Minion DPS' : 'DPS';
        summaryLines.push(`Life: ${Number(s.Life ?? 0).toLocaleString()} | ${dpsLabel}: ${Math.round(dps).toLocaleString()} | EHP: ${Number(s.TotalEHP ?? 0).toLocaleString()}`);
        summaryLines.push(`Resists: F${s.FireResist}% C${s.ColdResist}% L${s.LightningResist}% Ch${s.ChaosResist}%`);
      }

      const issuesResult = await handleGetBuildIssues({ getLuaClient: context.getLuaClient, ensureLuaClient: async () => {} }).catch(() => null);
      if (issuesResult) {
        // The same judge() list as get_build_issues (FR-A1): PoB's warnings, rule breaks (D-383) and engine comparisons.
        const { issues } = issuesResult;
        summaryLines.push('');
        if (issues.length > 0) {
          summaryLines.push('**Top Issues:**');
          summaryLines.push(...renderIssueLines(issues));
        } else {
          summaryLines.push("**Top Issues:** none (no PoB warning, no locked passive, no resistance gap, no max hit below the configured enemy's hit).");
        }
      }
    } catch { /* auto-context is best-effort */ }
    const summary = summaryLines.join('\n');

    const loadText = `✅ Build "${loaded.displayName}" loaded.\n${formatLoadedBuild(context.loadedBuild() ?? loaded)}${extra}` + (summary ? '\n---\n' + summary : '');

    return {
      content: [
        {
          type: "text" as const,
          text: loadText,
        },
      ],
    };
  });
}

/**
 * Stats that are defensive even though their names contain an offense word: the damage an enemy deals
 * to the character (`*EnemyDamage`), physical damage reduction and the max-hit-taken outputs.
 */
const DEFENSE_FIRST = [/EnemyDamage$/, /DamageReduction$/, /MaximumHitTaken$/, /EHP$/];
const OFFENSE_PATTERNS = [/DPS/, /Damage/, /Speed/, /Crit/, /Hit/, /Accuracy/, /Cost$/];
const DEFENSE_PATTERNS = [
  /Life/, /Mana/, /EnergyShield/, /Ward/, /Armour/, /Evasion/, /Evade/, /Deflect/, /Block/,
  /Resist/, /Regen/, /Leech/, /Recovery/, /Recharge/, /Dodge/, /Suppression/,
];
/**
 * D-460 (B4, Appendix A): the defence view's fields beyond the pools, defences and resistances: deflection's effect,
 * the chances not to be hit and to take damage (the configured hit kind's, and by hit kind), the evade chance by hit
 * kind, the chance to avoid all damage from hits, the hits to die (raw and mitigated), the stun threshold and the
 * chance to be stunned, and the companion's life and share of damage taken. Each is listed wherever PoB sets it.
 */
export const DEFENSE_DETAIL_FIELDS: readonly string[] = [
  'DeflectEffect',
  'ConfiguredNotHitChance', 'ConfiguredDamageChance', 'ConfiguredEvadeChance',
  'MeleeNotHitChance', 'ProjectileNotHitChance', 'SpellNotHitChance', 'SpellProjectileNotHitChance',
  'MeleeEvadeChance', 'ProjectileEvadeChance', 'SpellEvadeChance', 'SpellProjectileEvadeChance',
  'AvoidAllDamageFromHitsChance', 'NumberOfDamagingHits', 'NumberOfMitigatedDamagingHits',
  'StunThreshold', 'SelfStunChance', 'TotalCompanionLife', 'CompanionAllyDamageMitigation',
];
/**
 * Stats `lua_get_stats` lists even at 0: PoE2's evade and deflect chances (AC-E41), and the defence view's detail
 * fields wherever PoB sets them (D-460, B4): a 0% chance is itself the information.
 */
export const ALWAYS_SHOWN_STATS: ReadonlySet<string> = new Set(['EvadeChance', 'DeflectChance', ...DEFENSE_DETAIL_FIELDS]);
/** Defense keys listed first, in this order; the rest keep the engine's order. */
const DEFENSE_HEAD = ['TotalEHP', 'Life', 'EnergyShield', 'Mana'];
const OFFENSE_HEAD = ['CombinedDPS', 'TotalDPS', 'FullDPS', 'MinionTotalDPS', 'MinionCombinedDPS'];

/**
 * Splits `lua_get_stats`' default view into offense, defense and other. Each stat lands in exactly one
 * group: the defensive outputs whose names contain an offense word (`FireEnemyDamage`,
 * `PhysicalMaximumHitTaken`, `PhysicalDamageReduction`) go to defense, costs to offense.
 */
export function groupDefaultStats(entries: Array<[string, unknown]>): {
  offense: Array<[string, unknown]>;
  defense: Array<[string, unknown]>;
  other: Array<[string, unknown]>;
} {
  const offense: Array<[string, unknown]> = [];
  const defense: Array<[string, unknown]> = [];
  const other: Array<[string, unknown]> = [];
  for (const entry of entries) {
    const key = entry[0];
    if (DEFENSE_FIRST.some((re) => re.test(key))) defense.push(entry);
    else if (OFFENSE_PATTERNS.some((re) => re.test(key))) offense.push(entry);
    else if (DEFENSE_PATTERNS.some((re) => re.test(key))) defense.push(entry);
    else other.push(entry);
  }
  const byHead = (head: string[]) => ([a]: [string, unknown], [b]: [string, unknown]) => {
    const ia = head.indexOf(a);
    const ib = head.indexOf(b);
    return (ia < 0 ? head.length : ia) - (ib < 0 ? head.length : ib);
  };
  offense.sort(byHead(OFFENSE_HEAD));
  defense.sort(byHead(DEFENSE_HEAD));
  return { offense, defense, other };
}

/**
 * `lua_get_stats {category:'offense'}`'s 38 fields, in its order. C-45's breakdown measures the same
 * list per skill and stat set, and lists each block's non-zero fields in this order.
 */
export const OFFENSE_STAT_FIELDS: readonly string[] = [
  'TotalDPS', 'CombinedDPS', 'TotalDot', 'TotalDotDPS', 'WithBleedDPS', 'WithIgniteDPS',
  'WithPoisonDPS', 'IgniteDPS', 'BleedDPS', 'PoisonDPS', 'AverageDamage', 'AverageBurstDamage',
  'Speed', 'HitChance', 'CritChance', 'CritMultiplier', 'PreEffectiveCritChance',
  'EffectiveCritChance', 'MainHandAccuracy', 'OffHandAccuracy', 'ManaCost', 'ManaPerSecondCost',
  'LifeCost', 'LifePerSecondCost', 'ESCost', 'ESPerSecondCost', 'RageCost',
  // Minion stats (populated for summoner builds)
  'MinionTotalDPS', 'MinionCombinedDPS', 'MinionAverageDamage', 'MinionSpeed',
  'MinionLife', 'MinionArmour', 'MinionEnergyShield',
  'MinionFireResist', 'MinionColdResist', 'MinionLightningResist', 'MinionChaosResist',
];

/** A stat `lua_get_stats` lists: not null, and not 0. */
const nonZeroStat = (v: unknown) => v != null && v !== 0 && v !== '0';

/**
 * D-377: what a summon's breakdown block measures, after its heading: `, minion skill <k> <name>`, and the
 * minion skill's stat set when it has several. Empty for a skill without a minion.
 */
function minionSkillNote(minion: StatsBreakdown["skills"][number]["minion"]): string {
  if (!minion || minion.index === undefined || !minion.name) return "";
  const label = minion.statSets[minion.statSet - 1];
  const set = minion.statSets.length > 1 ? `, stat set ${minion.statSet}${label ? ` ${label}` : ""}` : "";
  return `, minion skill ${minion.index} ${minion.name}${set}`;
}

/**
 * C-45's view: one block per active skill and stat set, headed `## <skill> / <stat set label>
 * [skill_part <i>]`, listing its non-zero offense fields as `<Field>: <value>` in the offense order. A
 * summon's heading goes on to name its minion's selected skill (`, minion skill 2 Leap Slam`, D-377),
 * whose numbers are the block's `Minion` fields (D-376).
 */
export function renderStatsBreakdown(breakdown: StatsBreakdown): string {
  const group = `socket group ${breakdown.groupIndex}${breakdown.label ? ` (${breakdown.label})` : ''}`;
  if (breakdown.skills.length === 0) {
    return `The ${group} has no active skill, so there is nothing to break down.`;
  }
  const lines: string[] = [
    `=== PoB Offense Breakdown: ${group} ===`,
    'Each block is measured with that skill and stat set as the main selection; the build is left as it was. ' +
      'Skills are in active_skill_index order; select one with set_main_skill {group_index, active_skill_index, skill_part}.',
  ];
  if (breakdown.skills.some((skill) => minionSkillNote(skill.minion) !== '')) {
    lines.push("A summon's block measures its minion's selected skill (its Minion fields); select another with set_main_skill {group_index, minion_skill}.");
  }
  for (const skill of breakdown.skills) {
    for (const set of skill.statSets) {
      lines.push('', `## ${skill.name} / ${set.label} [skill_part ${set.index}]${minionSkillNote(skill.minion)}`);
      const shown = OFFENSE_STAT_FIELDS.filter((k) => nonZeroStat(set.output[k]));
      if (shown.length === 0) lines.push('(no non-zero offense fields)');
      for (const key of shown) lines.push(`${key}: ${set.output[key]}`);
    }
  }
  return lines.join('\n');
}

/**
 * `lua_get_stats`. Without `breakdown`, the default, `offense`, `defense` and `all` views. With
 * `breakdown: true` (C-45), the offense fields per active skill and per stat set of one socket group
 * (`groupIndex`, default: the main group), measured by the engine, which then restores the build
 * exactly (D-176).
 */
export async function handleLuaGetStats(
  context: LuaHandlerContext,
  category?: string,
  options: { breakdown?: unknown; groupIndex?: unknown; weaponSet?: unknown } = {},
) {
  return wrapHandler('get stats', async () => {
    const { breakdown, groupIndex, weaponSet } = options;
    if (breakdown !== undefined && typeof breakdown !== 'boolean') {
      throw new Error('breakdown must be true or false');
    }
    if (weaponSet !== undefined && !(typeof weaponSet === 'number' && Number.isInteger(weaponSet) && weaponSet >= 1 && weaponSet <= 3)) {
      throw new Error('weapon_set must be a weapon set: 1, 2 or 3');
    }
    if (weaponSet !== undefined && breakdown === true) {
      throw new Error('weapon_set does not combine with breakdown');
    }
    if (breakdown !== true && groupIndex !== undefined) {
      throw new Error('group_index applies only with breakdown: true');
    }
    if (breakdown === true) {
      if (category !== undefined && category !== 'offense') {
        throw new Error(`breakdown measures the offense fields only: use category 'offense' or leave category out (got '${category}')`);
      }
      if (groupIndex !== undefined && !(typeof groupIndex === 'number' && Number.isInteger(groupIndex) && groupIndex >= 1)) {
        throw new Error('group_index must be a socket group index (1-based)');
      }
    }

    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    if (breakdown === true) {
      const result = await luaClient.getStatsBreakdown({
        groupIndex: groupIndex as number | undefined,
        fields: [...OFFENSE_STAT_FIELDS],
      });
      return { content: [{ type: "text" as const, text: renderStatsBreakdown(result) }] };
    }

    // Map category to specific fields
    let fields: string[] | undefined;
    if (category === 'offense') {
      fields = [...OFFENSE_STAT_FIELDS];
    } else if (category === 'defense') {
      fields = [
        'Life', 'LifeRegen', 'LifeRegenRecovery', 'LifeLeechGainRate', 'LifeUnreserved',
        'Mana', 'ManaRegen', 'ManaRegenRecovery', 'ManaLeechGainRate', 'ManaUnreserved',
        'EnergyShield', 'EnergyShieldRegen', 'EnergyShieldRegenRecovery', 'EnergyShieldLeechGainRate',
        'Ward', 'Armour', 'Evasion', 'EvadeChance', 'DeflectionRating', 'DeflectChance',
        'PhysicalDamageReduction', 'BlockChance', 'SpellBlockChance', 'EffectiveBlockChance',
        'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist',
        'FireResistOverCap', 'ColdResistOverCap', 'LightningResistOverCap', 'ChaosResistOverCap',
        'TotalEHP', 'PhysicalMaximumHitTaken', 'FireMaximumHitTaken', 'ColdMaximumHitTaken',
        'LightningMaximumHitTaken', 'ChaosMaximumHitTaken',
        ...DEFENSE_DETAIL_FIELDS,
      ];
    }
    // If category is 'all' or undefined, get all stats (fields = undefined)

    const { _meta: meta, ...stats } = await luaClient.getStats(fields, weaponSet as number | undefined);

    const textLines: string[] = ['=== PoB Calculated Stats ===', ''];
    // The active passive spec's tree version (C-5 `_meta`), not the build file's game version.
    if (meta?.treeVersion) textLines.push(`Tree Version: ${meta.treeVersion}`, '');
    // With weapon_set: the set PoB calculated with, which is another when the main skill can't be used in the asked one.
    if (weaponSet !== undefined) {
      const measured = typeof meta?.weaponSet === 'number' ? meta.weaponSet : weaponSet;
      textLines.push(
        measured === weaponSet
          ? `Weapon Set: ${measured}`
          : `Weapon Set: ${measured} (asked for ${weaponSet}: the main skill can't be used in weapon set ${weaponSet})`,
        '',
      );
    }

    if (stats && typeof stats === 'object') {
      // Filter out zero/null/undefined values to reduce noise, except PoE2's avoidance layers: a 0%
      // evade or deflect chance is itself the information.
      const entries = Object.entries(stats).filter(([k, v]) => nonZeroStat(v) || (v != null && ALWAYS_SHOWN_STATS.has(k)));

      // Group by offense/defense if showing all. The default export is a bounded list (Lua
      // DEFAULT_STAT_FIELDS, E7), so every non-zero stat is shown, each in exactly one section.
      if (!category || category === 'all') {
        const groups = groupDefaultStats(entries);
        const sections: Array<[string, Array<[string, unknown]>]> = [
          ['**Offense:**', groups.offense],
          ['**Defense:**', groups.defense],
          ['**Other:**', groups.other],
        ];
        for (const [heading, group] of sections) {
          if (group.length === 0) continue;
          textLines.push(heading);
          for (const [key, value] of group) {
            textLines.push(`${key}: ${value}`);
          }
          textLines.push('');
        }
      } else {
        // Just show the requested category, skip zeros. A category's own list is shown whole (the defence list
        // holds 58 fields, D-460); any other view stops at 50.
        const maxStats = fields ? Math.max(50, fields.length) : 50;
        let shown = 0;
        for (const [key, value] of entries) {
          if (shown >= maxStats) break;
          textLines.push(`${key}: ${value}`);
          shown++;
        }

        if (entries.length > maxStats) {
          textLines.push('');
          textLines.push(`... and ${entries.length - maxStats} more stats`);
        }
      }
    } else {
      textLines.push('No stats available.');
    }
    const text = textLines.join('\n');

    return {
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    };
  });
}

export async function handleLuaGetTree(context: LuaHandlerContext, includeNodeIds?: boolean) {
  return wrapHandler('get passive tree', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    const tree = await luaClient.getTree();

    const textLines: string[] = ['=== PoB Passive Tree ===', ''];

    if (tree && typeof tree === 'object') {
      textLines.push(`Tree Version: ${tree.treeVersion ?? 'Unknown'}`);
      // The engine's own class and ascendancy names (the active spec's), never a PoE1 id table.
      const named = (name: string | undefined, id: number) => (name ? `${name} (ID: ${id})` : `ID ${id}`);
      textLines.push(`Class: ${named(tree.className, tree.classId)}`);
      textLines.push(`Ascendancy: ${named(tree.ascendClassName, tree.ascendClassId)}`);

      if (tree.secondaryAscendClassId) {
        textLines.push(`Secondary Ascendancy ID: ${tree.secondaryAscendClassId}`);
      }

      if (tree.nodes && Array.isArray(tree.nodes)) {
        textLines.push(`\nAllocated Nodes: ${tree.nodes.length} nodes`);
        if (includeNodeIds) {
          textLines.push(`Node IDs: ${tree.nodes.join(', ')}`);
        } else {
          textLines.push(`Node IDs: [omitted — use include_node_ids=true to see full list]`);
        }
      }
    } else {
      textLines.push('No tree data available.');
    }
    const text = textLines.join('\n');

    return {
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    };
  });
}

export async function handleLuaSetTree(context: LuaHandlerContext, args: any) {
  return wrapHandler('set passive tree', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    if (!Array.isArray(args.nodes)) {
      throw new Error('nodes must be an array');
    }

    // If classId/ascendClassId not provided, read them from current build to preserve class
    let classId = args.classId;
    let ascendClassId = args.ascendClassId;
    let secondaryAscendClassId = args.secondaryAscendClassId;
    let treeVersion = args.treeVersion;

    if (classId === undefined || ascendClassId === undefined) {
      const currentTree = await luaClient.getTree();
      classId = classId ?? (currentTree?.classId || 0);
      ascendClassId = ascendClassId ?? (currentTree?.ascendClassId || 0);
      secondaryAscendClassId = secondaryAscendClassId ?? (currentTree?.secondaryAscendClassId || 0);
      treeVersion = treeVersion ?? currentTree?.treeVersion;
    }

    const tree = await luaClient.setTree({
      classId,
      ascendClassId,
      secondaryAscendClassId,
      nodes: (args.nodes as string[]).map(Number),
      treeVersion,
    });

    const actualCount = (tree && Array.isArray(tree.nodes)) ? tree.nodes.length : args.nodes.length;
    const requested = args.nodes.length;
    const dropped = requested - actualCount;
    let text = `✅ Passive tree updated. Allocated ${actualCount} nodes.`;
    if (dropped > 0) {
      text += `\n⚠️  ${dropped} of ${requested} requested nodes were dropped (not connected to start or invalid IDs).`;
      text += `\nTip: Ensure the class is set correctly and nodes form a valid connected path from the starting node.`;
    }

    const ascUsed = tree?.ascendancyPointsUsed ?? 0;
    if (ascUsed > 8) {
      text += `\n🔴 ERROR: ${ascUsed} ascendancy points used (max 8). Remove ${ascUsed - 8} ascendancy node(s).`;
    }

    return {
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    };
  });
}

export async function handleLuaGetBuildInfo(context: LuaHandlerContext) {
  return wrapHandler('get build info', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const info = await luaClient.getBuildInfo();

    if (!info) {
      return {
        content: [{ type: "text" as const, text: "No build currently loaded. Use lua_load_build or lua_new_build first." }],
      };
    }

    const text = [
      '=== Build Info ===',
      '',
      formatLoadedBuild(context.loadedBuild()),
      `Name: ${info.name || 'Unnamed'}`,
      `Level: ${info.level ?? 'Unknown'}`,
      `Class: ${info.className || 'Unknown'}`,
      `Ascendancy: ${info.ascendClassName || 'None'}`,
      `Tree Version: ${info.treeVersion || 'Unknown'}`,
    ].join('\n');

    return {
      content: [{ type: "text" as const, text }],
    };
  });
}

export async function handleLuaReloadBuild(context: LuaHandlerContext, buildName?: string) {
  return wrapHandler('reload build', async () => {
    // Without a name, reload the file the engine's build came from (C-3 `loaded.path`).
    const current = context.loadedBuild();
    const target = buildName?.trim() || current?.path;
    if (!target) {
      throw new Error(
        `The engine's build ("${current?.displayName ?? 'none'}") did not come from a file and no build_name was provided. Use lua_load_build first.`,
      );
    }
    const loaded = await context.engine().loadFile(target);

    return {
      content: [{ type: "text" as const, text: `✅ Build "${loaded.path}" reloaded from disk.\n${formatLoadedBuild(loaded)}` }],
    };
  });
}

export async function handleUpdateTreeDelta(context: LuaHandlerContext, addNodes?: string[], removeNodes?: string[]) {
  return wrapHandler('update tree delta', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    if (!addNodes?.length && !removeNodes?.length) {
      throw new Error('At least one of add_nodes or remove_nodes must be provided.');
    }

    const params: { addNodes?: number[]; removeNodes?: number[] } = {};
    if (addNodes?.length)    params.addNodes    = addNodes.map(Number);
    if (removeNodes?.length) params.removeNodes = removeNodes.map(Number);

    const result = await luaClient.updateTreeDelta(params);
    const tree = result?.tree;
    const autoPathedNodes = result?.autoPathedNodes;
    const skippedAsc = result?.skippedAscendancyNodes;

    const actualCount = Array.isArray(tree?.nodes) ? tree.nodes.length : '?';
    const addedCount  = addNodes?.length ?? 0;
    const removedCount = removeNodes?.length ?? 0;

    let text = `✅ Tree delta applied.\n`;
    if (addedCount)    text += `  Added: ${addedCount} node(s)\n`;
    if (removedCount)  text += `  Removed: ${removedCount} node(s)\n`;
    text += `  Total allocated: ${actualCount} nodes\n`;

    // D-460 (B8): each auto-pathed node by name and id, in the engine's order (ids ascending).
    if (autoPathedNodes && autoPathedNodes.length > 0) {
      const names = result?.autoPathedNames ?? [];
      const listed = autoPathedNodes.map((id, i) => `${names[i] ?? '?'} [${id}]`).join(', ');
      text += `\nAuto-pathed ${autoPathedNodes.length} node(s): ${listed}`;
    }

    if (skippedAsc && skippedAsc.length > 0) {
      text += `\n🔴 BLOCKED: ${skippedAsc.length} ascendancy node(s) skipped — would exceed 8-point ascendancy cap (IDs: ${skippedAsc.join(', ')}).`;
    }

    if (addedCount > 0 && !autoPathedNodes?.length && !skippedAsc?.length) {
      text += `\n⚠️  If total count is lower than expected, some nodes may have been dropped (not connected or invalid IDs).`;
    }

    const ascUsed = tree?.ascendancyPointsUsed ?? 0;
    if (ascUsed > 8) {
      text += `\n🔴 ERROR: ${ascUsed} ascendancy points used (max 8). Remove ${ascUsed - 8} ascendancy node(s).`;
    }

    return {
      content: [{ type: "text" as const, text }],
    };
  });
}

/**
 * C-43a (D-425): `search_tree_nodes`' `from`, a class, an ascendancy (its class's start), a node id or an exact
 * node name, and the TreeService that measures each hit's distance from it on the static tree (no engine).
 */
export interface TreeDistanceRequest {
  from: string;
  treeService: Pick<TreeService, 'getTreeData' | 'resolveDistanceFrom' | 'distanceFrom'>;
}

/**
 * `search_tree_nodes` (C-43): nodes whose name or stats contain `keyword`, or every node of
 * `ascendancy` (a case-insensitive name; with it, `keyword` is optional). Lua sorts every match (type
 * rank, then name, then id) before the cut, so the shown nodes are the first `limit` of the full list.
 * With `distance` (C-43a), each hit gains `Distance: <n> points from <from>`, the points of the shortest legal
 * path (D-360) from that start or node on the static tree of the engine's tree version, the start not counted,
 * or `Distance: none` for an ascendancy hit or one no path reaches. Without it, the output is unchanged.
 */
export async function handleSearchTreeNodes(
  context: LuaHandlerContext,
  keyword?: string,
  nodeType?: string,
  maxResults?: number,
  includeAllocated?: boolean,
  ascendancy?: string,
  distance?: TreeDistanceRequest,
) {
  return wrapHandler('search tree nodes', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized. Use lua_start first.');
    }

    const query = keyword == null ? '' : String(keyword).trim();
    const ascendancyName = ascendancy == null ? '' : String(ascendancy).trim();
    if (query.length === 0 && ascendancyName.length === 0) {
      throw new Error(`keyword/query cannot be empty without an ascendancy (received: ${JSON.stringify(keyword)})`);
    }

    // C-43a: the static tree of the engine's tree version, and the start or node `from` names (an unknown one fails
    // before the search, listing the class names).
    const fromText = distance ? distance.from.trim() : '';
    let measure: ((id: number, engineAscendancy?: string) => string) | undefined;
    let fromLine: string | undefined;
    if (distance && fromText.length > 0) {
      const tree = await luaClient.getTree();
      const treeData = await distance.treeService.getTreeData(tree.treeVersion);
      const start = distance.treeService.resolveDistanceFrom(fromText, treeData);
      fromLine = `Distances from ${fromText} (${start.description}): passive points of the shortest path, the start not counted`;
      measure = (id, engineAscendancy) => {
        const node = treeData.nodes.get(String(id));
        if (!node || node.ascendancyName !== undefined || engineAscendancy) return 'Distance: none';
        const points = distance.treeService.distanceFrom(start.nodeId, String(id), treeData);
        return points === null ? 'Distance: none' : `Distance: ${points} points from ${fromText}`;
      };
    }

    // Limit results to prevent large responses
    const effectiveMaxResults = Math.min(maxResults || 20, 30); // Default 20, max 30

    const results = await luaClient.searchNodes({
      ...(query ? { keyword: query } : {}),
      ...(ascendancyName ? { ascendancy: ascendancyName } : {}),
      nodeType,
      maxResults: effectiveMaxResults,
      includeAllocated,
    });

    const textLines: string[] = ['=== Passive Tree Node Search ===', ''];
    if (query) textLines.push(`Searching for: "${query}"`);
    if (ascendancyName) textLines.push(`Ascendancy: ${ascendancyName}`);
    if (nodeType) {
      textLines.push(`Node type filter: ${nodeType}`);
    }
    if (fromLine) textLines.push(fromLine);
    textLines.push('');

    if (!results.nodes || results.nodes.length === 0) {
      textLines.push('No matching nodes found.', '');
      textLines.push('Tips:');
      textLines.push('- Try a shorter or more general keyword');
      textLines.push('- Check spelling');
      textLines.push('- Remove the node type filter to see more results');
    } else {
      const total = results.total ?? results.count;
      let countLine = `Found ${total} matching node${total === 1 ? '' : 's'}`;
      if (total > results.nodes.length) {
        countLine += ` (showing the first ${results.nodes.length}, sorted by type, then name)`;
      }
      countLine += ':';
      textLines.push(countLine, '');

      for (const node of results.nodes) {
        const allocatedTag = node.allocated ? " [ALLOCATED]" : "";
        const typeTag = node.type !== 'normal' ? ` [${node.type.toUpperCase()}]` : "";

        textLines.push(`**${node.name}**${typeTag}${allocatedTag}`);
        textLines.push(`  Node ID: ${node.id}`);

        if (node.ascendancyName) {
          textLines.push(`  Ascendancy: ${node.ascendancyName}`);
        }
        if (measure) textLines.push(`  ${measure(node.id, node.ascendancyName)}`);

        if (node.stats && node.stats.length > 0) {
          // Limit to first 3 stats to reduce response size
          const statsToShow = node.stats.slice(0, 3);
          textLines.push('  Stats:');
          for (const stat of statsToShow) {
            textLines.push(`    - ${stat}`);
          }
          if (node.stats.length > 3) {
            textLines.push(`    - ... and ${node.stats.length - 3} more`);
          }
        }
        // D-526: a multiple-choice node's options, by the id set_tree_state's variant_choices takes.
        if (node.options && node.options.length > 0) {
          textLines.push('  Options (choose with set_tree_state variant_choices):');
          for (const option of node.options) {
            textLines.push(`    - ${option.name} (option ${option.id})${option.chosen ? ' [CHOSEN]' : ''}: ${option.stats.join('; ')}`);
          }
        }

        textLines.push('');
      }
    }
    const text = textLines.join('\n');

    return {
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    };
  });
}

export async function handleListGems(
  context: LuaHandlerContext,
  opts: { type?: "active" | "support"; search?: string; tag?: string; skillType?: string; maxResults?: number; dedupeByName?: boolean } = {}
) {
  return wrapHandler('list gems', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized. Use lua_start first.');
    }

    const effectiveMax = Math.min(opts.maxResults || 60, 200);
    // C-56 (D-427): a PoB skill type by name; the engine fails an unknown one with the list of names.
    const result = await luaClient.listGems({
      type: opts.type,
      search: opts.search,
      tag: opts.tag,
      ...(opts.skillType !== undefined ? { skillType: opts.skillType } : {}),
      maxResults: effectiveMax,
      dedupeByName: opts.dedupeByName,
    });

    const lines: string[] = ['=== PoE2 Gem Database (from PoB engine) ==='];
    const filters: string[] = [];
    if (opts.type) filters.push(`type=${opts.type}`);
    if (opts.search) filters.push(`search="${opts.search}"`);
    if (opts.tag) filters.push(`tag=${opts.tag}`);
    if (opts.skillType !== undefined) filters.push(`skill_type=${opts.skillType}`);
    lines.push(filters.length ? `Filters: ${filters.join(', ')}` : 'Filters: none');

    if (!result.gems || result.gems.length === 0) {
      lines.push('', 'No matching gems found. Try a broader search or remove filters.');
      return { content: [{ type: "text" as const, text: lines.join('\n') }] };
    }

    let countLine = `Showing ${result.count} of ${result.total} matching gem${result.total === 1 ? '' : 's'}`;
    if (result.total > result.count) countLine += ` (raise maxResults to see more)`;
    lines.push(countLine, '');

    for (const g of result.gems) {
      const reqs = [
        g.reqStr ? `Str ${g.reqStr}` : null,
        g.reqDex ? `Dex ${g.reqDex}` : null,
        g.reqInt ? `Int ${g.reqInt}` : null,
      ].filter(Boolean).join(', ');
      lines.push(`**${g.name}** [${g.kind}${g.gemType ? `/${g.gemType}` : ''}]`);
      if (g.tags) lines.push(`  Tags: ${g.tags}`);
      if (g.gemFamily) lines.push(`  Family: ${g.gemFamily}`);
      const meta: string[] = [];
      if (g.maxLevel) meta.push(`max level ${g.maxLevel}`);
      if (reqs) meta.push(`reqs: ${reqs}`);
      if (meta.length) lines.push(`  ${meta.join(' | ')}`);
      lines.push('');
    }

    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

/**
 * `import_build` (C-17, D-50): decode a PoB2 export code or a share link, load it through the session,
 * and optionally save it into the builds folder.
 *
 * - Only a `<PathOfBuilding2>` root is accepted, and the code may inflate to at most 16 MiB
 *   (`buildCode.ts`): both fail before the engine's build is touched.
 * - `save_as` writes **the XML just loaded** through the build-file writer as `kind: 'engine'` (it is
 *   the engine's current build), so the loaded build is re-pointed at the saved file (D-51d). The bytes are
 *   the decoded code's, less PoB's `<ModRange>` copies on every item whose text carries a `{range:` tag
 *   (D-511, PG-109): the rule the engine's load applies, so the file holds what the engine loaded.
 * - Before the load, the writer checks the target (`checkBuildFile`, C-17 steps 1–3): a bad name, an
 *   existing target without `overwrite: true`, or a target that changed on disk since the engine loaded
 *   or the writer saved it refuses the call with the engine's build untouched.
 * - The write applies that changed-on-disk check again, against the fingerprint taken before the load
 *   (the load replaces the engine's record of its file). A PoB2 save that lands during the share-link
 *   fetch or the load is therefore still refused, never overwritten; the import then stays loaded,
 *   unsaved, and the error says so.
 */
export async function handleImportBuild(
  context: LuaHandlerContext,
  source: string,
  saveAs?: string,
  overwrite?: boolean,
) {
  return wrapHandler('import build', async () => {
    if (!source || !source.trim()) {
      throw new Error("Provide a PoB2 export code or a pobb.in/pastebin link as 'source'.");
    }
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized. Use lua_start first.');

    // Check save_as before the load (C-17 steps 1–3): once the engine holds the import, a refused save
    // can no longer leave the previous build in place. The guard carries the step-3 reference taken now,
    // while the engine's record still names the file it loaded.
    const guard = saveAs && saveAs.trim()
      ? await context.buildFileWriter.checkBuildFile({ name: saveAs, overwrite: overwrite === true, kind: 'engine' })
      : null;
    const target = guard?.path ?? null;

    const xml = await resolveBuildXml(source, context.fetch);

    const name = target ? path.posix.basename(target).replace(/\.xml$/i, '') : 'Imported build';
    const engine = context.engine();
    await engine.loadXml(xml, { displayName: name });
    const info = await luaClient.getBuildInfo();
    let skillGroups = 0;
    try { skillGroups = ((await luaClient.getSkills())?.groups || []).length; } catch { /* non-fatal */ }

    const lines: string[] = ['=== Build Imported ===', ''];
    lines.push(`Class: ${info?.className ?? 'Unknown'}${info?.ascendClassName && info.ascendClassName !== 'None' ? ` (${info.ascendClassName})` : ''}`);
    lines.push(`Level: ${info?.level ?? '?'}`);
    if (info?.treeVersion) lines.push(`Tree version: ${info.treeVersion}`);
    lines.push(`Socket groups: ${skillGroups}`);

    // Optionally persist to POB_DIRECTORY (C-17) so file-based tools (analyze_build, etc.) can use it.
    if (guard) {
      let result;
      try {
        result = await context.buildFileWriter.writeBuildFile({
          name: guard.path,
          bytes: dropModRangeCopies(xml),
          overwrite: overwrite === true,
          kind: 'engine',
          ctx: engine,
          guard,
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`${reason} The imported build is loaded in the engine but was not saved.`);
      }
      lines.push('', ...result.notices, result.message);
    }

    lines.push('', formatLoadedBuild(context.loadedBuild()));
    lines.push('', 'The build is loaded in the engine. Try: analyze_skills, suggest_supports, analyze_defenses, validate_build, lua_get_stats.');
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

export async function handleGetClasses(context: LuaHandlerContext) {
  return wrapHandler('get classes', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized. Use lua_start first.');

    const { classes } = await luaClient.getClasses();
    const lines: string[] = ['=== PoE2 Classes & Ascendancies (from PoB engine) ===', ''];
    lines.push('Use classId / ascendancy id with lua_set_tree.', '');
    for (const c of classes) {
      lines.push(`classId ${c.classId}: **${c.name}**`);
      if (c.ascendancies.length === 0) {
        lines.push('    (no ascendancies)');
      } else {
        for (const a of c.ascendancies) {
          lines.push(`    ascendancy ${a.id}: ${a.name}`);
        }
      }
    }
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

/** `[index] title — Class/Ascendancy, N points` for one `list_specs` entry. */
export function formatSpecSummary(s: SpecSummary): string {
  return `[${s.index}] ${s.title} — ${s.className || 'Unknown'}/${s.ascendClassName || 'None'}, ${s.pointsUsed} points`;
}

export async function handleCreateSpec(context: LuaHandlerContext, title?: string, copyFrom?: number, activate?: boolean) {
  return wrapHandler('create spec', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const params: { title?: string; copyFrom?: number; activate?: boolean } = {};
    if (title != null) params.title = title;
    if (copyFrom != null) params.copyFrom = copyFrom;
    if (activate != null) params.activate = activate;
    const created = await luaClient.createSpec(params);
    const { specs } = await luaClient.listSpecs();
    const newSpec = specs.find((s) => s.index === created.index);
    let text = `✅ Created new spec ${newSpec ? formatSpecSummary(newSpec) : `[${created.index}] ${created.title}`}.`;
    if (created.activated) text += '\nThis spec is now active.';
    text += `\n\nTotal specs: ${specs.length}. Use list_specs to see all, select_spec to switch.`;
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListSpecs(context: LuaHandlerContext) {
  return wrapHandler('list specs', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.listSpecs();
  if (!result.specs.length) {
    return { content: [{ type: "text" as const, text: `No specs found. Load a build first.` }] };
  }
  const textLines: string[] = [`=== Passive Tree Specs (${result.specs.length} total) ===`, ''];
  for (const s of result.specs) {
    textLines.push(`${s.active ? '▶' : ' '} [${s.index}] ${s.title}`);
    textLines.push(`      Class: ${s.className || 'Unknown'} / ${s.ascendClassName || 'None'}`);
    textLines.push(`      Points: ${s.pointsUsed}  |  Tree: ${s.treeVersion}`);
  }
  textLines.push(`\nActive: Spec ${result.activeSpec}. Use select_spec to switch.`);
  const text = textLines.join('\n');
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleSelectSpec(context: LuaHandlerContext, index: number) {
  return wrapHandler('select spec', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const selected = await luaClient.selectSpec(index);
  const { specs } = await luaClient.listSpecs();
  const active = specs.find((s) => s.index === selected.activeSpec);
  let text = `✅ Switched to Spec ${selected.activeSpec}`;
  text += active ? ` — ${formatSpecSummary(active)}` : ` — ${selected.title}`;
  text += `.\n\nStats have been recalculated for this spec.`;
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleDeleteSpec(context: LuaHandlerContext, index: number) {
  return wrapHandler('delete spec', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.deleteSpec(index);
    let text = `✅ Deleted spec ${result.deleted}. ${result.remaining} spec(s) remaining.`;
    text += `\n\nActive: Spec ${result.activeSpec}. Use list_specs to see all.`;
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleRenameSpec(context: LuaHandlerContext, index: number, title: string) {
  return wrapHandler('rename spec', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.renameSpec(index, title);
    const text = `✅ Spec ${result.index} renamed to "${result.title}".`;
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListItemSets(context: LuaHandlerContext) {
  return wrapHandler('list item sets', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.listItemSets();
  if (!result.itemSets.length) {
    return { content: [{ type: "text" as const, text: "No item sets found. Load a build first." }] };
  }
  const textLines: string[] = [`=== Item Sets (${result.itemSets.length} total) ===`, ''];
  for (const s of result.itemSets) {
    textLines.push(`${s.active ? '▶' : ' '} [${s.id}] ${s.title}${s.active ? ' (active)' : ''}`);
  }
  textLines.push(`\nActive: Item Set ${result.activeItemSet}. Use select_item_set to switch.`);
  const text = textLines.join('\n');
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleSelectItemSet(context: LuaHandlerContext, id: number) {
  return wrapHandler('select item set', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.selectItemSet(id);
  const text = `✅ Switched to Item Set ${result.activeItemSet} — ${result.title}.\n\nStats have been recalculated for this item set.`;
  return { content: [{ type: "text" as const, text }] };
  });
}

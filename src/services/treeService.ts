import path from "path";
import type {
  PassiveTreeNode,
  PassiveTreeData,
  TreeDataCache,
  PoBBuild,
  TreeAnalysisResult,
  PathOptimization,
  EfficiencyScore,
  OptimizationSuggestion,
} from "../types.js";
import { BuildService } from "./buildService.js";
import { resolvePobSrc, type PobPathEnv } from "../engine/pobPath.js";
import { readTreeRaw, treeFileOf, treeVersionsIn } from "./treeFile.js";

export class TreeService {
  private treeDataCache: Map<string, TreeDataCache> = new Map();
  private buildService: BuildService;
  private env: PobPathEnv;

  constructor(buildService: BuildService, env: PobPathEnv) {
    this.buildService = buildService;
    this.env = env;
  }

  /**
   * Load the PoE2 passive tree graph for the given version.
   *
   * Tree data is read from the local PathOfBuilding-PoE2 checkout
   * (<resolvePobSrc>/TreeData/<version>/tree.json, or tree.lua when it ships only that) so the pathing/optimization
   * tools use the EXACT same tree the live engine does. If the requested
   * version isn't present locally (e.g. 'Unknown', or a PoE1 version string
   * from an older build), we fall back to the newest version in the checkout.
   */
  async getTreeData(version?: string): Promise<PassiveTreeData> {
    const effective = this.resolveVersion(version);
    const cached = this.treeDataCache.get(effective);
    if (cached) {
      console.error(`[Tree Cache] Hit for version ${effective}`);
      return cached.data;
    }
    console.error(`[Tree Cache] Miss for version ${effective}`);
    const treeData = this.loadTreeDataFromLocal(effective);
    this.treeDataCache.set(effective, { data: treeData, timestamp: Date.now() });
    return treeData;
  }

  async refreshTreeData(version?: string): Promise<void> {
    if (version) {
      this.treeDataCache.delete(version);
      console.error(`[Tree Cache] Cleared cache for version ${version}`);
    } else {
      this.treeDataCache.clear();
      console.error(`[Tree Cache] Cleared all cached tree data`);
    }
  }

  /** Directory holding per-version PoE2 tree data in the PoB checkout. */
  private getForkTreeDataDir(): string {
    return path.join(resolvePobSrc(this.env), "TreeData");
  }

  private hasLocalVersion(version: string): boolean {
    if (!version || !/^\d+_\d+$/.test(version)) return false;
    return treeFileOf(this.getForkTreeDataDir(), version) !== null;
  }

  /** Newest PoE2 tree version present in the checkout (e.g. '0_5'). */
  private resolveDefaultVersion(): string {
    try {
      // tree.json, or tree.lua for a version that ships only that (PoB 0.25's 1_0): treeFile.ts.
      const versions = treeVersionsIn(this.getForkTreeDataDir());
      if (versions.length) return versions[versions.length - 1];
    } catch {
      // fall through to default
    }
    return "0_5";
  }

  /** Use the requested version if present locally; otherwise the newest available. */
  private resolveVersion(version?: string): string {
    return version && this.hasLocalVersion(version) ? version : this.resolveDefaultVersion();
  }

  private loadTreeDataFromLocal(version: string): PassiveTreeData {
    const dir = this.getForkTreeDataDir();
    if (treeFileOf(dir, version) === null) {
      throw new Error(
        `PoE2 passive tree data not found at ${path.join(dir, version)} (tree.json or tree.lua). ` +
          "Run `mise run pob:fetch` to fetch the pinned PathOfBuilding-PoE2 checkout."
      );
    }
    const raw = readTreeRaw(dir, version);
    const treeData = this.buildTreeDataFromJson(raw, version);
    console.error(
      `[Tree Data] Loaded ${treeData.nodes.size} nodes for version ${version} from local checkout`
    );
    return treeData;
  }

  /**
   * Convert a parsed PoE2 tree.json into our PassiveTreeData graph.
   *
   * PoE2 stores each edge on ONE endpoint only (node A lists B in
   * `connections`, but B may not list A). Pathfinding needs an undirected
   * graph, so we symmetrize: every connection A->B populates both A and B's
   * adjacency (`out`, which the BFS treats as neighbors).
   */
  buildTreeDataFromJson(raw: any, version: string): PassiveTreeData {
    const nodes = new Map<string, PassiveTreeNode>();
    const rawNodes = (raw && raw.nodes) || {};

    for (const id of Object.keys(rawNodes)) {
      const rn = rawNodes[id] || {};
      const node: PassiveTreeNode = { skill: parseInt(id, 10) };
      if (rn.name) node.name = rn.name;
      if (rn.icon) node.icon = rn.icon;
      if (Array.isArray(rn.stats) && rn.stats.length > 0) node.stats = rn.stats;
      if (rn.isKeystone) node.isKeystone = true;
      if (rn.isNotable) node.isNotable = true;
      if (rn.isMastery) node.isMastery = true;
      if (rn.isJewelSocket) node.isJewelSocket = true;
      if (rn.isAscendancyStart) node.isAscendancyStart = true;
      if (Array.isArray(rn.classesStart) && rn.classesStart.length > 0) {
        node.isClassStart = true;
        node.classesStart = rn.classesStart.map(String);
      }
      if (rn.ascendancyName) node.ascendancyName = rn.ascendancyName;
      node.out = [];
      node.in = [];
      nodes.set(id, node);
    }

    const addEdge = (fromId: string, toId: string) => {
      const from = nodes.get(fromId);
      if (from && from.out && !from.out.includes(toId)) from.out.push(toId);
    };
    for (const id of Object.keys(rawNodes)) {
      const conns = rawNodes[id] && rawNodes[id].connections;
      if (!Array.isArray(conns)) continue;
      for (const c of conns) {
        const toId = String(c && typeof c === "object" && c.id != null ? c.id : c);
        if (!nodes.has(toId)) continue;
        addEdge(id, toId); // A -> B
        addEdge(toId, id); // B -> A (symmetrize)
      }
    }

    const classes = (Array.isArray(raw?.classes) ? raw.classes : [])
      .filter((c: any) => c && typeof c.name === "string")
      .map((c: any) => ({
        name: String(c.name),
        ascendancies: (Array.isArray(c.ascendancies) ? c.ascendancies : [])
          .map((a: any) => (a && (a.name ?? a.id)) as unknown)
          .filter((n: unknown): n is string => typeof n === "string" && n.length > 0),
      }));

    return { nodes, version, classes };
  }

  /** C-43a: every class name a start carries (`classesStart`: Path of Exile 2's and the tree's legacy ones), sorted. */
  classStartNames(treeData: PassiveTreeData): string[] {
    const names = new Set<string>();
    for (const node of treeData.nodes.values()) for (const n of node.classesStart ?? []) names.add(n);
    return [...names].sort();
  }

  /**
   * C-43a: the node a distance is measured from. `from` is, in this order (names case-insensitive): a class name
   * (Path of Exile 2's or the tree's legacy one), meaning the start whose `classesStart` names it; an ascendancy
   * name, meaning its class's start; a node id; or an exact node name. A name that several nodes bear is refused
   * with their ids. Anything else is refused with the valid class names.
   */
  resolveDistanceFrom(from: string, treeData: PassiveTreeData): { nodeId: string; description: string } {
    const wanted = from.trim();
    const lower = wanted.toLowerCase();
    const startOf = (className: string): string | undefined => {
      for (const [id, node] of treeData.nodes) {
        if ((node.classesStart ?? []).some((n) => n.toLowerCase() === className.toLowerCase())) return id;
      }
      return undefined;
    };
    const startText = (id: string) => `the ${(treeData.nodes.get(id)?.classesStart ?? []).join(" and ")} start, node ${id}`;

    const className = this.classStartNames(treeData).find((n) => n.toLowerCase() === lower);
    if (className) {
      const id = startOf(className)!;
      return { nodeId: id, description: startText(id) };
    }
    for (const cls of treeData.classes ?? []) {
      const asc = cls.ascendancies.find((a) => a.toLowerCase() === lower);
      if (!asc) continue;
      const id = startOf(cls.name);
      if (id) return { nodeId: id, description: `a ${cls.name} ascendancy: ${startText(id)}` };
    }
    if (/^\d+$/.test(wanted) && treeData.nodes.has(String(Number(wanted)))) {
      const id = String(Number(wanted));
      const node = treeData.nodes.get(id)!;
      return { nodeId: id, description: node.isClassStart ? startText(id) : `${node.name ?? "Unnamed"}, node ${id}` };
    }
    const named = [...treeData.nodes.entries()].filter(([, n]) => (n.name ?? "").toLowerCase() === lower);
    if (named.length === 1) {
      const [id, node] = named[0];
      return { nodeId: id, description: node.isClassStart ? startText(id) : `${node.name}, node ${id}` };
    }
    if (named.length > 1) {
      const ids = named.map(([id]) => Number(id)).sort((a, b) => a - b);
      const shown = ids.slice(0, 10).join(", ") + (ids.length > 10 ? `, and ${ids.length - 10} more` : "");
      throw new Error(`from "${wanted}" names ${ids.length} nodes (ids ${shown}); pass one node's id`);
    }
    throw new Error(
      `unknown from "${wanted}": not a class, an ascendancy, a node id or an exact node name; valid class names: ${this.classStartNames(treeData).join(", ")}`,
    );
  }

  /**
   * C-43a: the points of the shortest legal path (D-360's start and exit rule) from node `fromId` to `targetId`,
   * the start not counted, as `findShortestPaths` gives it with `fromId` as the only allocated node; null when no
   * path reaches the target.
   */
  distanceFrom(fromId: string, targetId: string, treeData: PassiveTreeData): number | null {
    const paths = this.findShortestPaths(new Set([fromId]), targetId, treeData);
    return paths.length > 0 ? paths[0].cost : null;
  }

  async mapNodesToDetails(
    nodeIds: string[],
    treeData: PassiveTreeData
  ): Promise<{ nodes: PassiveTreeNode[]; invalidIds: string[] }> {
    const nodes: PassiveTreeNode[] = [];
    const invalidIds: string[] = [];

    for (const nodeId of nodeIds) {
      const numericId = parseInt(nodeId, 10);

      // Skip cluster jewel socket nodes (IDs >= 65536)
      // These are dynamically generated by PoB and won't be in static tree data
      if (numericId >= 65536) {
        continue;
      }

      const node = treeData.nodes.get(nodeId);
      if (!node) {
        invalidIds.push(nodeId);
      } else {
        nodes.push(node);
      }
    }

    return { nodes, invalidIds };
  }

  categorizeNodes(nodes: PassiveTreeNode[]): {
    keystones: PassiveTreeNode[];
    notables: PassiveTreeNode[];
    jewels: PassiveTreeNode[];
    normal: PassiveTreeNode[];
  } {
    const keystones: PassiveTreeNode[] = [];
    const notables: PassiveTreeNode[] = [];
    const jewels: PassiveTreeNode[] = [];
    const normal: PassiveTreeNode[] = [];

    for (const node of nodes) {
      if (node.isKeystone) {
        keystones.push(node);
      } else if (node.isNotable || node.isMastery) {
        notables.push(node);
      } else if (node.isJewelSocket) {
        jewels.push(node);
      } else {
        normal.push(node);
      }
    }

    return { keystones, notables, jewels, normal };
  }

  calculatePassivePoints(build: PoBBuild, allocatedCount: number): {
    total: number;
    available: number;
  } {
    const level = parseInt(build.Build?.level || "1");

    // Base points: 1 per level starting at level 2
    // Plus quest rewards: approximately 22-24 points
    const basePoints = Math.max(0, level - 1);
    const questPoints = 22; // Approximate
    const available = basePoints + questPoints;

    return {
      total: allocatedCount,
      available,
    };
  }

  detectArchetype(keystones: PassiveTreeNode[], notables: PassiveTreeNode[]): {
    archetype: string;
    confidence: string;
  } {
    const archetypeMarkers: string[] = [];
    let confidence = "Low";

    // Keystone-based detection
    for (const keystone of keystones) {
      const name = keystone.name || "";
      const stats = keystone.stats?.join(" ") || "";

      if (name === "Resolute Technique") {
        archetypeMarkers.push("Attack-based (Non-crit)");
        confidence = "High";
      } else if (name === "Chaos Inoculation") {
        archetypeMarkers.push("Energy Shield");
        confidence = "High";
      } else if (name === "Acrobatics" || name === "Phase Acrobatics") {
        archetypeMarkers.push("Evasion/Dodge");
        confidence = "High";
      } else if (name === "Avatar of Fire") {
        archetypeMarkers.push("Fire Conversion");
        confidence = "High";
      } else if (name === "Elemental Overload") {
        archetypeMarkers.push("Elemental (Non-crit scaling)");
        confidence = "High";
      } else if (name === "Point Blank") {
        archetypeMarkers.push("Projectile Attack");
        confidence = "High";
      } else if (stats.includes("Critical")) {
        archetypeMarkers.push("Critical Strike");
        confidence = "Medium";
      } else if (name === "Pain Attunement") {
        archetypeMarkers.push("Low Life");
        confidence = "High";
      }
    }

    // Analyze life/ES focus from notables
    let lifeCount = 0;
    let esCount = 0;
    for (const notable of notables.slice(0, 20)) { // Check first 20 notables
      const stats = notable.stats?.join(" ") || "";
      if (stats.toLowerCase().includes("maximum life")) lifeCount++;
      if (stats.toLowerCase().includes("energy shield")) esCount++;
    }

    if (lifeCount > esCount + 2 && !archetypeMarkers.includes("Energy Shield")) {
      archetypeMarkers.push("Life-based");
      if (confidence === "Low") confidence = "Medium";
    } else if (esCount > lifeCount + 2 && !archetypeMarkers.includes("Energy Shield")) {
      archetypeMarkers.push("Hybrid Life/ES");
      if (confidence === "Low") confidence = "Medium";
    }

    if (archetypeMarkers.length === 0) {
      return { archetype: "Unspecified", confidence: "Low" };
    }

    return {
      archetype: archetypeMarkers.join(", "),
      confidence,
    };
  }

  /**
   * D-360 (WU-66): the steps a path may take, so the path tools keep the tree valid in shape (one start exit per
   * tree, one tree per start, an alternate start only while its node is allocated, one ascendancy tree). PoB's
   * own pathing never passes through a start either (PassiveSpec:BuildPathFromNode); PoB2 v0.23.1 doesn't count
   * exits, so the rule is ours. A start is open when it is allocated: a class start, or an ascendancy node with
   * main-tree links (an alternate start: Path of the Sorceress, 12795, links the Sorceress start's exits 4739 and
   * 44871); its exits are its main-tree links, and it holds a tree once one of them is allocated. A step from
   * `fromId` to `toId`:
   * - never enters a start: allocated starts are where the search begins, and a path never passes through an
   *   unallocated one;
   * - leaves a start for the main tree only from an open start that holds no tree;
   * - from the main tree, never enters an open start's exit or an ascendancy node (it would be cut off from the
   *   ascendancy start). A loop through two exits of one start is legal (D-364); the tools just never route one.
   * D-463: `jewelStarts`, the class starts the loaded build's socketed jewels open (Split Personality, while its socket
   * is reached without that start: `get_tree`'s `jewelStarts`), are open starts too, though PoB never allocates them.
   */
  private treeStepRule(
    allocatedNodes: Set<string>,
    treeData: PassiveTreeData,
    jewelStarts: ReadonlySet<string> = new Set(),
  ): (fromId: string, toId: string) => boolean {
    const nodes = treeData.nodes;
    const isStart = (n: PassiveTreeNode) => n.isClassStart === true || n.isAscendancyStart === true;
    const isMain = (n: PassiveTreeNode) => n.ascendancyName === undefined && !isStart(n);
    const exitsOf = new Map<string, string[]>();
    const openExit = new Set<string>();
    for (const id of new Set([...allocatedNodes, ...jewelStarts])) {
      const n = nodes.get(id);
      if (!n || !(n.isClassStart === true || n.ascendancyName !== undefined)) continue;
      const exits = [...(n.out || []), ...(n.in || [])].filter((o) => {
        const other = nodes.get(o);
        return other !== undefined && isMain(other);
      });
      if (exits.length === 0) continue;
      exitsOf.set(id, exits);
      for (const e of exits) openExit.add(e);
    }
    const holdsTree = (id: string) => exitsOf.get(id)!.some((e) => allocatedNodes.has(e));
    return (fromId, toId) => {
      const from = nodes.get(fromId);
      const to = nodes.get(toId);
      if (!from || !to) return true;
      if (isStart(to)) return false;
      if (isMain(to)) {
        if (!isMain(from)) return exitsOf.has(fromId) && !holdsTree(fromId);
        return !openExit.has(toId);
      }
      return !isMain(from);
    };
  }

  /**
   * The unallocated notables and keystones within `maxDistance` steps of the allocated tree (D-360's legal steps), and,
   * D-463, of the starts the socketed jewels open (`jewelStarts`).
   */
  findNearbyNodes(
    allocatedNodes: Set<string>,
    treeData: PassiveTreeData,
    maxDistance: number,
    filter?: string,
    jewelStarts: ReadonlySet<string> = new Set(),
  ): Array<{ node: PassiveTreeNode; nodeId: string; distance: number; pathCost: number }> {
    const results: Array<{ node: PassiveTreeNode; nodeId: string; distance: number; pathCost: number }> = [];

    // BFS from all allocated nodes simultaneously (multi-source BFS).
    // This is O(V+E) — correct and optimal for unit-weight graphs, and avoids
    // the O(V²) linear scan of the previous Dijkstra implementation.
    // Uses bidirectional edges (both `out` and `in`) for consistency with findShortestPaths.
    const visited = new Set<string>();
    const distance = new Map<string, number>();
    const queue: Array<{ nodeId: string; dist: number }> = [];

    // Seed BFS with all currently allocated nodes, and the jewels' open starts (D-463), at distance 0
    for (const nodeId of new Set([...allocatedNodes, ...jewelStarts])) {
      if (treeData.nodes.has(nodeId)) {
        visited.add(nodeId);
        distance.set(nodeId, 0);
        queue.push({ nodeId, dist: 0 });
      }
    }

    const filterLower = filter?.toLowerCase();
    const step = this.treeStepRule(allocatedNodes, treeData, jewelStarts);

    let head = 0;
    while (head < queue.length) {
      const { nodeId: currentId, dist } = queue[head++];

      // Prune: don't explore beyond maxDistance
      if (dist >= maxDistance) continue;

      const currentNode = treeData.nodes.get(currentId);
      if (!currentNode) continue;

      // Traverse both directions — PoB tree edges are bidirectional
      const neighbors = [...(currentNode.out || []), ...(currentNode.in || [])];
      for (const neighborId of neighbors) {
        if (visited.has(neighborId)) continue;
        if (!step(currentId, neighborId)) continue;
        visited.add(neighborId);

        const neighborDist = dist + 1;
        distance.set(neighborId, neighborDist);

        const neighborNode = treeData.nodes.get(neighborId);
        if (!neighborNode) continue;

        // Collect unallocated notables/keystones within range
        if ((neighborNode.isNotable || neighborNode.isKeystone) && !allocatedNodes.has(neighborId)) {
          if (filterLower) {
            const statsText = (neighborNode.stats || []).join(' ').toLowerCase();
            const nameText = (neighborNode.name || '').toLowerCase();
            if (statsText.includes(filterLower) || nameText.includes(filterLower)) {
              results.push({ node: neighborNode, nodeId: neighborId, distance: neighborDist, pathCost: neighborDist });
            }
          } else {
            results.push({ node: neighborNode, nodeId: neighborId, distance: neighborDist, pathCost: neighborDist });
          }
        }

        queue.push({ nodeId: neighborId, dist: neighborDist });
      }
    }

    results.sort((a, b) => a.distance - b.distance);
    return results;
  }

  /**
   * The shortest path from the allocated tree to `targetNodeId` (D-360's legal steps), the target last, the allocated
   * node it starts from left out. D-460 (B8): `weaponSetNodes`, the allocated nodes tagged to a weapon set, are neither
   * starts nor steps, so the path to an untagged node runs through untagged allocated nodes only, as PoB connects one
   * (PassiveSpec:CanPathThroughAllocMode). D-463: a path may also leave a start a socketed jewel opens (`jewelStarts`),
   * as it leaves any open start; the start itself is left out of the path, as an allocated start is.
   */
  findShortestPaths(
    allocatedNodes: Set<string>,
    targetNodeId: string,
    treeData: PassiveTreeData,
    maxPaths: number = 1,
    weaponSetNodes: ReadonlySet<string> = new Set(),
    jewelStarts: ReadonlySet<string> = new Set(),
  ): Array<{ nodes: string[]; cost: number }> {
    // Multi-source BFS from all untagged allocated nodes (and the jewels' open starts) toward the target.
    // O(V+E) — correct and optimal for unit-weight graphs.
    // Bidirectional edges: PoB tree edges are traversable both ways.
    const visited = new Set<string>();
    const previous = new Map<string, string | null>();
    const queue: string[] = [];
    const step = this.treeStepRule(allocatedNodes, treeData, jewelStarts);
    const seeds = new Set([...allocatedNodes, ...jewelStarts]);

    for (const nodeId of seeds) {
      if (treeData.nodes.has(nodeId)) {
        visited.add(nodeId);
        if (weaponSetNodes.has(nodeId)) continue;
        previous.set(nodeId, null);
        queue.push(nodeId);
      }
    }

    let head = 0;
    let found = false;

    while (head < queue.length) {
      const currentId = queue[head++];
      if (currentId === targetNodeId) { found = true; break; }

      const currentNode = treeData.nodes.get(currentId);
      if (!currentNode) continue;

      const neighbors = [...(currentNode.out || []), ...(currentNode.in || [])];
      for (const neighborId of neighbors) {
        if (visited.has(neighborId)) continue;
        if (!step(currentId, neighborId)) continue;
        visited.add(neighborId);
        previous.set(neighborId, currentId);
        queue.push(neighborId);
      }
    }

    if (!found && !visited.has(targetNodeId)) return [];

    // Reconstruct the path from target back to the closest allocated node (or open start)
    const path: string[] = [];
    let current: string | null = targetNodeId;
    while (current !== null && !seeds.has(current)) {
      path.unshift(current);
      current = previous.get(current) ?? null;
    }

    return [{ nodes: path, cost: path.length }];
  }

  calculatePathingEfficiency(
    allocatedNodes: PassiveTreeNode[],
    keystones: PassiveTreeNode[],
    notables: PassiveTreeNode[],
    jewels: PassiveTreeNode[]
  ): string {
    const totalNodes = allocatedNodes.length;
    const destinationNodes = keystones.length + notables.length + jewels.length;
    const pathingNodes = totalNodes - destinationNodes;

    if (totalNodes === 0) return "No nodes allocated";

    const ratio = pathingNodes / destinationNodes;

    if (ratio < 1.5) {
      return "Excellent";
    } else if (ratio < 2.5) {
      return "Good";
    } else if (ratio < 3.5) {
      return "Moderate";
    } else {
      return "Inefficient";
    }
  }

  // Helper methods for optimization
  private buildNodeGraph(allocatedNodes: PassiveTreeNode[], allTreeNodes: Map<string, PassiveTreeNode>): Map<string, string[]> {
    const graph = new Map<string, string[]>();
    const allocatedIds = new Set(allocatedNodes.map(n => String(n.skill)));

    for (const node of allocatedNodes) {
      const nodeId = String(node.skill);
      const neighbors: string[] = [];

      // Add outgoing connections that are also allocated
      if (node.out) {
        for (const outId of node.out) {
          if (allocatedIds.has(outId)) {
            neighbors.push(outId);
          }
        }
      }

      // Add incoming connections that are also allocated
      if (node.in) {
        for (const inId of node.in) {
          if (allocatedIds.has(inId)) {
            neighbors.push(inId);
          }
        }
      }

      graph.set(nodeId, neighbors);
    }

    return graph;
  }

  private findShortestPath(graph: Map<string, string[]>, start: string, end: string): string[] | null {
    if (start === end) return [start];

    const queue: Array<{node: string; path: string[]}> = [{node: start, path: [start]}];
    const visited = new Set<string>([start]);

    while (queue.length > 0) {
      const current = queue.shift()!;

      const neighbors = graph.get(current.node) || [];
      for (const neighbor of neighbors) {
        if (visited.has(neighbor)) continue;

        const newPath = [...current.path, neighbor];
        if (neighbor === end) {
          return newPath;
        }

        visited.add(neighbor);
        queue.push({node: neighbor, path: newPath});
      }
    }

    return null; // No path found
  }

  private analyzePathOptimizations(
    allocatedNodes: PassiveTreeNode[],
    keystones: PassiveTreeNode[],
    notables: PassiveTreeNode[],
    jewels: PassiveTreeNode[],
    allTreeNodes: Map<string, PassiveTreeNode>
  ): PathOptimization[] {
    const optimizations: PathOptimization[] = [];
    const graph = this.buildNodeGraph(allocatedNodes, allTreeNodes);
    const allocatedIds = new Set(allocatedNodes.map(n => String(n.skill)));

    // Find starting node (usually ascendancy start or class start)
    const startNode = allocatedNodes.find(n => n.isAscendancyStart) || allocatedNodes[0];
    if (!startNode) return optimizations;

    const startId = String(startNode.skill);
    const destinations = [...keystones, ...notables, ...jewels];

    // For each destination, compare actual path length vs optimal
    for (const dest of destinations) {
      const destId = String(dest.skill);
      const shortestPath = this.findShortestPath(graph, startId, destId);

      if (shortestPath && shortestPath.length > 1) {
        // Calculate optimal length (this is already the shortest in allocated nodes)
        const optimalLength = shortestPath.length - 1; // Subtract 1 for node count

        // For now, we can't calculate "true optimal" without pathfinding through unallocated nodes
        // So we flag paths that seem long relative to destination value
        if (optimalLength > 6) {
          optimizations.push({
            destination: dest.name || `Node ${destId}`,
            currentLength: optimalLength,
            optimalLength: optimalLength, // Same for now
            pointsSaved: 0, // Would need advanced analysis
            suggestion: `Path to ${dest.name || `Node ${destId}`} is ${optimalLength} points long. Consider checking if there's a more efficient route.`
          });
        }
      }
    }

    return optimizations;
  }

  private calculateEfficiencyScores(
    allocatedNodes: PassiveTreeNode[],
    keystones: PassiveTreeNode[],
    notables: PassiveTreeNode[],
    normalNodes: PassiveTreeNode[]
  ): EfficiencyScore[] {
    const scores: EfficiencyScore[] = [];

    // Score normal nodes (pathing nodes)
    for (const node of normalNodes) {
      const statsCount = node.stats?.length || 0;
      const statsPerPoint = statsCount; // Simple metric: number of stats

      scores.push({
        nodeId: String(node.skill),
        nodeName: node.name || `Node ${node.skill}`,
        statsPerPoint,
        isLowValue: statsCount === 0 // Pure pathing node with no stats
      });
    }

    return scores;
  }

  private identifyLowEfficiencyNodes(scores: EfficiencyScore[]): EfficiencyScore[] {
    return scores.filter(s => s.isLowValue || s.statsPerPoint < 1);
  }

  private findReachableHighValueNotables(
    allocatedNodes: PassiveTreeNode[],
    allTreeNodes: Map<string, PassiveTreeNode>
  ): PassiveTreeNode[] {
    const reachable: PassiveTreeNode[] = [];
    const allocatedIds = new Set(allocatedNodes.map(n => String(n.skill)));

    // Find nodes that are 1-2 steps away from allocated nodes
    for (const allocNode of allocatedNodes) {
      const neighbors = [...(allocNode.out || []), ...(allocNode.in || [])];

      for (const neighborId of neighbors) {
        if (allocatedIds.has(neighborId)) continue;

        const neighbor = allTreeNodes.get(neighborId);
        if (neighbor && (neighbor.isNotable || neighbor.isKeystone)) {
          // Check if not already in reachable list
          if (!reachable.find(n => n.skill === neighbor.skill)) {
            reachable.push(neighbor);
          }
        }
      }
    }

    return reachable.slice(0, 5); // Return top 5
  }

  private generateOptimizationSuggestions(
    pathOptimizations: PathOptimization[],
    efficiencyScores: EfficiencyScore[],
    reachableNotables: PassiveTreeNode[],
    archetype: string,
    keystones: PassiveTreeNode[],
    notables: PassiveTreeNode[]
  ): OptimizationSuggestion[] {
    const suggestions: OptimizationSuggestion[] = [];

    // Path optimization suggestions
    for (const opt of pathOptimizations.slice(0, 3)) { // Top 3
      suggestions.push({
        type: 'path',
        priority: opt.currentLength > 8 ? 'high' : 'medium',
        title: `Long path to ${opt.destination}`,
        description: opt.suggestion,
        pointsSaved: opt.pointsSaved
      });
    }

    // Efficiency suggestions
    const lowEfficiencyNodes = this.identifyLowEfficiencyNodes(efficiencyScores);
    if (lowEfficiencyNodes.length > 3) {
      suggestions.push({
        type: 'efficiency',
        priority: 'medium',
        title: 'Multiple low-efficiency pathing nodes detected',
        description: `Found ${lowEfficiencyNodes.length} nodes with minimal stats. Consider reviewing your tree pathing for potential point savings.`,
        potentialGain: `Could potentially save ${Math.floor(lowEfficiencyNodes.length * 0.3)} points`
      });
    }

    // Reachable notables suggestions
    if (reachableNotables.length > 0) {
      const notableNames = reachableNotables.map(n => n.name || `Node ${n.skill}`).slice(0, 3);
      suggestions.push({
        type: 'reachable',
        priority: 'medium',
        title: 'High-value notables within reach',
        description: `Consider allocating these nearby notables: ${notableNames.join(', ')}. They align with your build direction.`,
        potentialGain: `1-3 additional points for significant stat gains`
      });
    }

    // AI-contextual suggestions (data structure for AI to reason about)
    suggestions.push({
      type: 'ai-context',
      priority: 'low',
      title: 'AI Analysis Available',
      description: this.buildAIContextData(archetype, keystones, notables, reachableNotables),
      potentialGain: 'AI can provide contextual suggestions based on build goals'
    });

    return suggestions;
  }

  private buildAIContextData(
    archetype: string,
    keystones: PassiveTreeNode[],
    notables: PassiveTreeNode[],
    reachableNotables: PassiveTreeNode[]
  ): string {
    let context = `Build Archetype: ${archetype}\n\n`;
    context += `Allocated Keystones: ${keystones.map(k => k.name).join(', ')}\n\n`;
    context += `Notable Passives (count): ${notables.length}\n\n`;
    context += `Reachable High-Value Notables:\n`;

    for (const notable of reachableNotables) {
      context += `- ${notable.name}: ${notable.stats?.join('; ') || 'No stats'}\n`;
    }

    context += `\n[AI can analyze this data to provide build-specific recommendations based on player goals and meta knowledge]`;

    return context;
  }

  async analyzePassiveTree(build: PoBBuild): Promise<TreeAnalysisResult | null> {
    try {
      // Extract allocated node IDs
      const nodeIds = this.buildService.parseAllocatedNodes(build);
      if (nodeIds.length === 0) {
        return null; // No tree data in build
      }

      // Determine tree version from build
      let treeVersion = this.buildService.extractBuildVersion(build);
      if (treeVersion === "Unknown") {
        treeVersion = "3_26";
      }

      // Get tree data (with caching)
      const treeData = await this.getTreeData(treeVersion);

      // Map node IDs to details
      const { nodes: allocatedNodes, invalidIds } = await this.mapNodesToDetails(nodeIds, treeData);

      // If there are invalid nodes, fail with error
      if (invalidIds.length > 0) {
        const requestedVersion = treeVersion;
        const actualVersion = treeData.version;
        let errorMsg = `Invalid passive tree data detected.\n\nThe following node IDs could not be found in the passive tree data:\n${invalidIds.map(id => `- Node ID: ${id}`).join('\n')}\n\n`;

        if (requestedVersion !== actualVersion) {
          errorMsg += `Build tree version: ${requestedVersion}\n`;
          errorMsg += `Available tree data: ${actualVersion} (fell back because ${requestedVersion} data not available yet)\n\n`;
          errorMsg += `This means your build uses passive tree nodes from PoE ${requestedVersion} that don't exist in ${actualVersion}.\n`;
          errorMsg += `Path of Building Community hasn't released tree data for ${requestedVersion} yet.\n\n`;
          errorMsg += `Options:\n`;
          errorMsg += `1. Wait for PoB to release ${requestedVersion} tree data\n`;
          errorMsg += `2. Use a build from an earlier patch (${actualVersion} or earlier)\n`;
          errorMsg += `3. The analysis may work partially - some stats will be shown but tree analysis will fail\n`;
        } else {
          errorMsg += `This usually means:\n1. The build is from an outdated league/patch\n2. The build file is corrupted\n3. The passive tree data needs to be refreshed\n\nPlease verify the build is from the current league or use a build from the active league.`;
        }

        throw new Error(errorMsg);
      }

      // Categorize nodes
      const { keystones, notables, jewels, normal } = this.categorizeNodes(allocatedNodes);

      // Calculate points (exclude ascendancy nodes - they use separate point pool)
      const nonAscendancyNodes = allocatedNodes.filter(node => !node.ascendancyName);
      const points = this.calculatePassivePoints(build, nonAscendancyNodes.length);

      // Detect archetype
      const { archetype, confidence } = this.detectArchetype(keystones, notables);

      // Analyze pathing
      const pathingEfficiency = this.calculatePathingEfficiency(allocatedNodes, keystones, notables, jewels);

      // Version detection
      const buildVersion = this.buildService.extractBuildVersion(build);
      const treeDataVersion = treeData.version;
      const versionMismatch = buildVersion !== "Unknown" && !treeDataVersion.includes(buildVersion);

      // Phase 2: Generate optimization suggestions
      let optimizationSuggestions: OptimizationSuggestion[] = [];
      try {
        const pathOptimizations = this.analyzePathOptimizations(
          allocatedNodes,
          keystones,
          notables,
          jewels,
          treeData.nodes
        );

        const efficiencyScores = this.calculateEfficiencyScores(
          allocatedNodes,
          keystones,
          notables,
          normal
        );

        const reachableNotables = this.findReachableHighValueNotables(
          allocatedNodes,
          treeData.nodes
        );

        optimizationSuggestions = this.generateOptimizationSuggestions(
          pathOptimizations,
          efficiencyScores,
          reachableNotables,
          archetype,
          keystones,
          notables
        );
      } catch (error) {
        console.error('[Optimization] Failed to generate suggestions:', error);
        // Continue without optimization suggestions
      }

      return {
        totalPoints: points.total,
        availablePoints: points.available,
        allocatedNodes,
        keystones,
        notables,
        jewels,
        normalNodes: normal,
        archetype,
        archetypeConfidence: confidence,
        pathingEfficiency,
        buildVersion,
        treeVersion: treeDataVersion,
        versionMismatch,
        invalidNodeIds: [],
        optimizationSuggestions,
      };
    } catch (error) {
      console.error('[Tree Analysis] Error:', error);
      throw error;
    }
  }
}

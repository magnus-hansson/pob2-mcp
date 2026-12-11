/**
 * The pin's newest passive tree, the one the compile measures on (`latestTreeVersion`), read as tree.json has it
 * (`src/services/treeFile.ts`: tree.json, else tree.lua). Tests read node facts from here, so a pin upgrade that brings a
 * new tree moves no literal version.
 */
import path from 'path';
import { readTreeRaw, treeVersionsIn } from '../../src/services/treeFile';

const REPO = path.resolve(__dirname, '..', '..');

/** The pinned checkout's `src/TreeData`. */
export const TREE_DATA = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src', 'TreeData');

/** The newest tree version the pin ships (`1_0` at PoB 0.25). */
export const NEWEST_TREE: string = treeVersionsIn(TREE_DATA).pop()!;

let cached: any;

/** The newest tree's data, as tree.json has it (read once). */
export function newestTreeRaw(): any {
  cached ??= readTreeRaw(TREE_DATA, NEWEST_TREE);
  return cached;
}

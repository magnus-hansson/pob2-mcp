/**
 * A PoE2 passive tree version's data file in the PoB checkout (`<src>/TreeData/<version>/`): `tree.json`, or, when the
 * version ships without one, `tree.lua` read as the same JSON (PoB 0.25 ships the 1.0 tree as `tree.lua` only; see
 * `luaTable.ts`). Every reader of a version's tree data goes through here, so a version counts as present when either
 * file is there.
 */
import fs from 'fs';
import path from 'path';
import { parseLuaTable } from './luaTable.js';

const VERSION = /^\d+_\d+$/;

/** The version's data file, `tree.json` before `tree.lua`, or null when it has neither (or isn't a version name). */
export function treeFileOf(treeDataDir: string, version: string): string | null {
  if (!VERSION.test(version)) return null;
  for (const name of ['tree.json', 'tree.lua']) {
    const file = path.join(treeDataDir, version, name);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** The versions in `treeDataDir` that have a data file, oldest first (`0_5` before `1_0`). */
export function treeVersionsIn(treeDataDir: string): string[] {
  return fs
    .readdirSync(treeDataDir)
    .filter((v) => treeFileOf(treeDataDir, v) !== null)
    .sort((a, b) => {
      const [am, an] = a.split('_').map(Number);
      const [bm, bn] = b.split('_').map(Number);
      return am - bm || an - bn;
    });
}

/** The version's tree data as tree.json has it. Throws when the version has no data file. */
export function readTreeRaw(treeDataDir: string, version: string): any {
  const file = treeFileOf(treeDataDir, version);
  if (file === null) throw new Error(`no passive tree data for version ${version} in ${treeDataDir}`);
  const text = fs.readFileSync(file, 'utf8');
  return file.endsWith('.json') ? JSON.parse(text) : parseLuaTable(text);
}

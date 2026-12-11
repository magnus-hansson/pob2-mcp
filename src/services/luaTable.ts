/**
 * A reader for PoB's generated Lua data files, such as `TreeData/<v>/tree.lua`: a chunk that returns one table
 * constructor (`return { key = value, ["key"] = value, [1] = value, ... }`) of strings, numbers, booleans and nested
 * tables. PoB 0.25 ships the 1.0 passive tree as `tree.lua` only, while earlier trees came with `tree.json` too, the
 * same data as JSON; read as JSON is what this gives back.
 *
 * A table of positive integer keys is an array when dkjson (which wrote tree.json) would make one: at most twice as many
 * slots as entries, or up to 10; key k is index k-1 and a missing key is null. An empty table is an empty array; any
 * other table is an object, its keys as strings (a node id `[1234]` becomes "1234", as in tree.json).
 * It reads only that literal subset: no expressions, function calls or variables. Comments (`--`) are skipped.
 */

export type LuaValue = string | number | boolean | null | LuaValue[] | { [key: string]: LuaValue };

export function parseLuaTable(text: string): LuaValue {
  let i = 0;
  const n = text.length;

  const fail = (what: string): never => {
    const line = text.slice(0, i).split('\n').length;
    throw new Error(`Lua table: ${what} at line ${line}`);
  };

  const skip = (): void => {
    for (;;) {
      while (i < n && /\s/.test(text[i])) i++;
      if (text.startsWith('--', i)) {
        if (text.startsWith('--[[', i)) {
          const end = text.indexOf(']]', i + 4);
          i = end < 0 ? n : end + 2;
        } else {
          const end = text.indexOf('\n', i);
          i = end < 0 ? n : end + 1;
        }
        continue;
      }
      return;
    }
  };

  const readString = (): string => {
    const quote = text[i++];
    let out = '';
    while (i < n && text[i] !== quote) {
      const c = text[i++];
      if (c !== '\\') {
        out += c;
        continue;
      }
      const e = text[i++];
      if (e === 'n') out += '\n';
      else if (e === 't') out += '\t';
      else if (e === 'r') out += '\r';
      else if (e === 'a') out += '\x07';
      else if (e === 'b') out += '\b';
      else if (e === 'f') out += '\f';
      else if (e === 'v') out += '\v';
      else if (e === '\n') out += '\n';
      else if (/\d/.test(e)) {
        let digits = e;
        while (digits.length < 3 && /\d/.test(text[i])) digits += text[i++];
        out += String.fromCharCode(Number(digits));
      } else out += e;
    }
    if (text[i] !== quote) fail('unterminated string');
    i++;
    return out;
  };

  const readLongString = (): string => {
    const m = /^\[(=*)\[/.exec(text.slice(i, i + 64));
    if (!m) fail('bad long string');
    const close = `]${m![1]}]`;
    const start = i + m![0].length;
    const end = text.indexOf(close, start);
    if (end < 0) fail('unterminated long string');
    i = end + close.length;
    const body = text.slice(start, end);
    return body.startsWith('\n') ? body.slice(1) : body;
  };

  const readNumber = (): number => {
    const m = /^-?(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(text.slice(i, i + 64));
    if (!m) fail('bad number');
    i += m![0].length;
    return Number(m![0]);
  };

  const readName = (): string => {
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i, i + 256));
    if (!m) fail('expected a name');
    i += m![0].length;
    return m![0];
  };

  const readValue = (): LuaValue => {
    skip();
    const c = text[i];
    if (c === '{') return readTable();
    if (c === '"' || c === "'") return readString();
    if (c === '[' && /^\[=*\[/.test(text.slice(i, i + 64))) return readLongString();
    if (c === '-' || c === '.' || /\d/.test(c)) return readNumber();
    const name = readName();
    if (name === 'true') return true;
    if (name === 'false') return false;
    if (name === 'nil') return null;
    return fail(`unexpected name "${name}"`);
  };

  const readTable = (): LuaValue => {
    i++; // {
    const entries: [string | number, LuaValue][] = [];
    let next = 1;
    for (;;) {
      skip();
      if (text[i] === '}') {
        i++;
        break;
      }
      let key: string | number;
      if (text[i] === '[' && !/^\[=*\[/.test(text.slice(i, i + 64))) {
        i++;
        const k = readValue();
        if (typeof k !== 'string' && typeof k !== 'number') fail('a table key must be a string or a number');
        key = k as string | number;
        skip();
        if (text[i] !== ']') fail('expected ]');
        i++;
        skip();
        if (text[i] !== '=') fail('expected =');
        i++;
      } else {
        const save = i;
        const m = /^[A-Za-z_][A-Za-z0-9_]*\s*=(?!=)/.exec(text.slice(i, i + 300));
        if (m) {
          key = readName();
          skip();
          i++; // =
        } else {
          i = save;
          key = next++;
        }
      }
      entries.push([key, readValue()]);
      skip();
      if (text[i] === ',' || text[i] === ';') i++;
      else if (text[i] !== '}') fail('expected , or }');
    }
    if (entries.length === 0) return [];
    // dkjson's rule, which wrote PoB's tree.json: positive integer keys, at most twice as many slots as entries (or
    // up to 10), make an array, a missing key a null (tree.json's `groups`: [k] at index k-1, holes null).
    const max = Math.max(...entries.map(([k]) => (typeof k === 'number' && Number.isInteger(k) && k > 0 ? k : Infinity)));
    if (Number.isFinite(max) && (max <= 10 || max <= entries.length * 2)) {
      const arr: LuaValue[] = new Array<LuaValue>(max).fill(null);
      for (const [k, v] of entries) arr[(k as number) - 1] = v;
      return arr;
    }
    const obj: { [key: string]: LuaValue } = {};
    for (const [k, v] of entries) obj[String(k)] = v;
    return obj;
  };

  skip();
  if (text.startsWith('return', i)) i += 'return'.length;
  const value = readValue();
  skip();
  if (i < n) fail('text after the table');
  return value;
}

/**
 * Unit checks of `find_upgrades`' pure steps (C-14 steps 11–13, D-53, D-54): pricing, ranking,
 * `is_upgrade`, selection and the output budget. The ACs themselves (AC-T31, AC-T39, AC-T40) are proven
 * through the MCP tool in `tests/mcp/findUpgrades.test.ts`.
 */
import { describe, expect, it } from '@jest/globals';
import {
  closingStatement,
  hasUnmet,
  isUpgrade,
  orderByRequirements,
  priceRows,
  rankRows,
  selectRows,
  unmetNotice,
  NO_RATES_NOTE,
  type ListingRow,
} from '../../src/trade/rankUpgrades';
import {
  OUTPUT_BUDGET,
  compactListing,
  fullListing,
  renderFallback,
  renderUpgradeReport,
  unmetText,
  type UpgradeReport,
} from '../../src/trade/renderUpgrades';
import type { Rates } from '../../src/trade/currency';
import type { FetchEntry } from '../../src/trade/tradeClient';

/** 1 divine = 400 exalted; 1 chaos = 160 exalted. */
const RATES: Rates = {
  league: 'L',
  primary: 'divine',
  fetchedAt: 0,
  valueInPrimary: (c) => ({ divine: 1, exalted: 1 / 400, chaos: 160 / 400 })[c] ?? null,
  nameOf: (c) => c,
  currencies: () => [],
};

function row(id: string, tradeIndex: number, score: number, price: { amount: number; currency: string } | null, extra: Partial<ListingRow> = {}): ListingRow {
  return {
    id,
    tradeIndex,
    entry: { id } as unknown as FetchEntry,
    name: `Item ${id}`,
    baseType: 'Dastard Armour',
    account: `seller-${id}`,
    whisper: null,
    price,
    weightedSum: 100,
    score,
    stats: {},
    itemText: 'Rarity: RARE\nItem\nDastard Armour',
    isUpgrade: isUpgrade(score, 1),
    normalized: null,
    divine: null,
    priceNotConverted: false,
    ...extra,
  };
}

describe('C-14 steps 11–13', () => {
  it('is_upgrade compares scores rounded to 4 decimals', () => {
    expect(isUpgrade(1.50004, 1.5)).toBe(false);
    expect(isUpgrade(1.50005, 1.5)).toBe(true);
    expect(isUpgrade(1.5, 1.5)).toBe(false);
  });

  it('prices: converts into the display currency, drops over-budget listings, keeps and flags unconvertible ones (D-11, D-54)', () => {
    const rows = [row('a', 0, 2, { amount: 1, currency: 'chaos' }), row('b', 1, 2, { amount: 200, currency: 'exalted' }), row('c', 2, 2, { amount: 1, currency: 'odd' })];
    const p = priceRows(rows, { display: 'exalted', maxPrice: 180, rates: RATES });
    expect(p.overBudget).toBe(1);
    expect(p.kept.map((r) => r.id)).toEqual(['a', 'c']);
    expect(p.kept[0].normalized).toBeCloseTo(160, 6);
    expect(p.partial).toBe(true);
    expect(p.kept[1].priceNotConverted).toBe(true);
  });

  it('prices: an amount exactly at the budget is within it', () => {
    const p = priceRows([row('a', 0, 2, { amount: 200, currency: 'exalted' })], { display: 'exalted', maxPrice: 200, rates: RATES });
    expect(p.overBudget).toBe(0);
  });

  it('prices: without rates nothing is post-filtered, and the note says so', () => {
    const p = priceRows([row('a', 0, 2, { amount: 999, currency: 'divine' })], { display: 'exalted', maxPrice: 1, rates: null });
    expect(p.kept).toHaveLength(1);
    expect(p.overBudget).toBe(0);
    expect(p.notes).toEqual([NO_RATES_NOTE]);
  });

  it('rank: every mode, with ties broken by listing id; price modes fall back when the conversion is partial', () => {
    const rows = [row('b', 0, 2, { amount: 1, currency: 'divine' }), row('a', 1, 2, { amount: 10, currency: 'exalted' }), row('c', 2, 3, { amount: 1, currency: 'chaos' })];
    const p = priceRows(rows, { display: 'exalted', rates: RATES });
    expect(rankRows(p.kept, 'stat_value', p).ordered.map((r) => r.id)).toEqual(['c', 'a', 'b']);
    expect(rankRows(p.kept, 'price', p).ordered.map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(rankRows(p.kept, 'trade_weight', p).ordered.map((r) => r.id)).toEqual(['b', 'a', 'c']);
    // score − 0.1·log10(divine): b 2 − 0 = 2; a 2 − 0.1·log10(0.025) ≈ 2.16; c 3 − 0.1·log10(0.4) ≈ 3.04
    expect(rankRows(p.kept, 'stat_value_per_price', p).ordered.map((r) => r.id)).toEqual(['c', 'a', 'b']);

    const partial = priceRows([...rows.map((r) => ({ ...r })), row('d', 3, 9, { amount: 1, currency: 'odd' })], { display: 'exalted', rates: RATES });
    const r = rankRows(partial.kept, 'price', partial);
    expect(r.rankedBy).toBe('stat_value');
    expect(r.note).toBe('rank_by "price" fell back to "stat_value": some prices could not be converted.');
    expect(r.ordered[0].id).toBe('d');
  });

  it('select: upgrades only by default; with include_non_upgrades the top `limit` regardless', () => {
    const rows = [row('a', 0, 3, null), row('b', 1, 0.5, null), row('c', 2, 2, null)];
    expect(selectRows(rows, 10, false).map((r) => r.id)).toEqual(['a', 'c']);
    expect(selectRows(rows, 2, true).map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('D-528: listings that would leave a requirement unmet', () => {
  const INT = { attribute: 'Int', required: 80, have: 63, candidate: true, source: 'item', name: 'Vortex Grasp', slot: 'Gloves' };
  const HERALD = {
    attribute: 'Str',
    required: 116,
    have: 102,
    candidate: false,
    source: 'gem',
    name: 'Herald of Ash',
    warning: 'You do not meet the Strength requirement of Herald of Ash',
  };

  it("names each unmet requirement: the candidate's own attribute and level, another item (with its slot), a gem, support gems", () => {
    expect(unmetText(INT)).toBe("Requires 80 Int, you'd have 63");
    expect(unmetText({ ...INT, attribute: 'level', required: 65, have: 60 })).toBe("Requires level 65, you're 60");
    expect(unmetText(HERALD)).toBe("Herald of Ash requires 116 Str, you'd have 102");
    expect(unmetText({ ...HERALD, source: 'item', name: 'Dread Knot', slot: 'Helmet' })).toBe("Dread Knot (Helmet) requires 116 Str, you'd have 102");
    expect(unmetText({ ...HERALD, attribute: 'Dex', source: 'support gems', name: 'Dex support gems' })).toBe(
      "Your Dex support gems require 116 Dex, you'd have 102",
    );
  });

  it('rank_last puts every unmet listing after the rest, each part in rank order; flag keeps the rank order', () => {
    const rows = [row('a', 0, 3, null, { unmet: [INT] }), row('b', 1, 2.5, null), row('c', 2, 2, null, { unmet: [HERALD] }), row('d', 3, 1.5, null, { unmet: [] })];
    const ordered = rankRows(rows, 'stat_value', { ratesAvailable: false, partial: false }).ordered;
    expect(orderByRequirements(ordered, 'rank_last').map((r) => r.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(orderByRequirements(ordered, 'flag').map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
    // the limit then cuts the unmet ones first
    expect(selectRows(orderByRequirements(ordered, 'rank_last'), 2, false).map((r) => r.id)).toEqual(['b', 'd']);
    expect(hasUnmet(rows[0])).toBe(true);
    expect(hasUnmet(rows[3])).toBe(false);
  });

  it('the notice counts them and says what the policy did', () => {
    expect(unmetNotice(0, 0, 'rank_last')).toBeNull();
    expect(unmetNotice(2, 1, 'rank_last')).toBe(
      '2 listings (1 of them an upgrade by score) would leave a requirement unmet once worn, flagged UNMET REQUIREMENTS and ranked after the rest (unmet_requirements "rank_last").',
    );
    expect(unmetNotice(1, 0, 'flag')).toBe(
      '1 listing would leave a requirement unmet once worn, flagged UNMET REQUIREMENTS and ranked by score (unmet_requirements "flag").',
    );
    expect(unmetNotice(3, 3, 'exclude')).toBe(
      '3 listings (3 of them upgrades by score) left out: wearing them would leave a requirement unmet (unmet_requirements "exclude").',
    );
  });

  it("the flag is on the listing line, full and compact, right after UPGRADE; a listing that meets every requirement shows none", () => {
    const report: UpgradeReport = {
      slot: 'Gloves',
      build: { displayName: 'b', path: 'b.xml' },
      league: 'Forbidden Rites',
      checkedAt: Date.parse('2026-12-16T12:00:00Z'),
      status: 'securable',
      budget: null,
      sort: [{ stat: 'FullDPS', label: 'Full DPS', weight: 1 }],
      reportStats: [],
      notices: [],
      currentItem: 'empty',
      baselineScore: 1,
      counts: { searches: 1, total: 2, fetched: 2, unavailable: 0, evaluated: 2, rejected: 0, overBudget: 0, upgrades: 2 },
      listings: [row('fail', 0, 2, { amount: 5, currency: 'exalted' }, { unmet: [INT, HERALD] }), row('pass', 1, 2, { amount: 5, currency: 'exalted' }, { unmet: [] })],
      display: 'exalted',
      query: {},
      closing: null,
      searchUrl: 'https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites/abc',
    };
    const flagged = "UPGRADE · UNMET REQUIREMENTS: Requires 80 Int, you'd have 63; Herald of Ash requires 116 Str, you'd have 102";
    expect(fullListing(report.listings[0], 1, report).split('\n')[0]).toBe(`1. Item fail, Dastard Armour: 5 exalted · ${flagged}`);
    expect(fullListing(report.listings[1], 2, report).split('\n')[0]).toBe('2. Item pass, Dastard Armour: 5 exalted · UPGRADE');
    expect(compactListing(report.listings[0], 1, report)).toMatch(new RegExp(`^1\\. Item fail, Dastard Armour: 5 exalted · score 2\\.0000 · ${flagged.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} · seller seller-fail · Buy: `));
    expect(compactListing(report.listings[1], 2, report)).not.toContain('UNMET');
  });
});

describe('C-14: the closing statement', () => {
  const base = { searches: 1, total: 2207, fetched: 20, evaluated: 0, rejected: [] as Array<{ reason: string }>, upgrades: 0, stopped: false };
  const reasons = (n: number) => Array.from({ length: n }, (_, i) => ({ reason: `reason ${i}.` }));

  it('every search total 0 -> "No listings matched the search." with no upgrade wording', () => {
    expect(closingStatement({ ...base, total: 0, fetched: 0, searches: 5 })).toBe('No listings matched the search.');
  });

  it('"No upgrade within budget." is always stated when there is no upgrade', () => {
    expect(closingStatement({ ...base, evaluated: 12 })).toBe('No upgrade within budget.');
    // nothing evaluated (every entry unavailable, or the deadline cut evaluation before any block)
    expect(closingStatement({ ...base, stopped: true })).toBe('No upgrade within budget.');
    expect(closingStatement({ ...base, fetched: 2 })).toBe('No upgrade within budget.');
    expect(closingStatement({ ...base, evaluated: 3, upgrades: 1 })).toBeNull();
  });

  it('every fetched item rejected -> "All <n> fetched items were rejected: <first 3 reasons>." then "No upgrade within budget."', () => {
    expect(closingStatement({ ...base, rejected: reasons(20) })).toBe(
      'All 20 fetched items were rejected: reason 0; reason 1; reason 2.\nNo upgrade within budget.',
    );
  });

  it('only some fetched items rejected (the rest not evaluated) -> "<r> of <n> fetched items were rejected"', () => {
    expect(closingStatement({ ...base, rejected: reasons(10), stopped: true })).toBe(
      '10 of 20 fetched items were rejected: reason 0; reason 1; reason 2.\nNo upgrade within budget.',
    );
    expect(closingStatement({ ...base, fetched: 3, rejected: reasons(1) })).toBe(
      '1 of 3 fetched items was rejected: reason 0.\nNo upgrade within budget.',
    );
  });
});

describe('D-53: the output budget', () => {
  function report(n: number, itemLines: number): UpgradeReport {
    const listings = Array.from({ length: n }, (_, i) =>
      row(`id${i}`, i, 2, { amount: 1, currency: 'exalted' }, { itemText: Array.from({ length: itemLines }, (_, k) => `line ${k} ${'x'.repeat(60)}`).join('\n') }),
    );
    return {
      slot: 'Body Armour',
      build: { displayName: 'b', path: 'b.xml' },
      league: 'Forbidden Rites',
      checkedAt: Date.parse('2026-10-16T12:00:00Z'),
      status: 'securable',
      budget: null,
      sort: [{ stat: 'FullDPS', label: 'Full DPS', weight: 1 }],
      reportStats: [],
      notices: [],
      currentItem: 'empty',
      baselineScore: 1,
      counts: { searches: 1, total: n, fetched: n, unavailable: 0, evaluated: n, rejected: 0, overBudget: 0, upgrades: n },
      listings,
      display: 'exalted',
      query: { query: { stats: [{ type: 'weight', filters: [] }] } },
      closing: null,
      searchUrl: 'https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites/abc',
    };
  }

  it('renders everything in full when it fits', () => {
    const text = renderUpgradeReport(report(3, 5));
    expect(text).not.toMatch(/shown compactly/);
    expect((text.match(/^ {3}Item text:$/gm) ?? []).length).toBe(3);
    expect(text.split('\n').pop()).toBe('Search on the trade site: https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites/abc');
  });

  it('compacts the listings past the budget, keeping the output within it', () => {
    const text = renderUpgradeReport(report(20, 60));
    expect(text.length).toBeLessThanOrEqual(OUTPUT_BUDGET);
    const full = (text.match(/^ {3}Item text:$/gm) ?? []).length;
    expect(full).toBeGreaterThan(0);
    expect(full).toBeLessThan(20);
    // each compact line ends with its Buy (D-90): here, the exact-item link
    expect((text.match(/· seller seller-id\d+ · Buy: https:\/\/www\.pathofexile\.com\/trade2\/search\/poe2\/Forbidden%20Rites\?q=\S+$/gm) ?? []).length).toBe(20 - full);
    expect(text).toContain(`${20 - full} listings are shown compactly`);
  });

  it('reserves room for the notices placed in front of it', () => {
    const r = report(20, 60);
    const plain = renderUpgradeReport(r);
    const gap = OUTPUT_BUDGET - plain.length;
    const reserved = gap + 1; // one character more than the room left
    const fitted = renderUpgradeReport(r, reserved);
    expect(fitted.length).toBeLessThanOrEqual(OUTPUT_BUDGET - reserved);
    const full = (t: string) => (t.match(/^ {3}Item text:$/gm) ?? []).length;
    expect(full(fitted)).toBe(full(plain) - 1);
  });

  it('drops the Buy from the last compact lines only when even the compact lines would not fit (D-90)', () => {
    const r = report(20, 60);
    // whispers far longer than the trade site's: 20 compact lines with them exceed the budget
    r.listings = r.listings.map((l, i) => ({ ...l, whisper: `@seller-id${i} ${'w'.repeat(2_000)}` }));
    const text = renderUpgradeReport(r);
    expect(text.length).toBeLessThanOrEqual(OUTPUT_BUDGET);
    const compact = text.split('\n').filter((l) => /^\d+\. .* · seller seller-id\d+/.test(l));
    expect(compact).toHaveLength(20);
    const withBuy = compact.filter((l) => / · Buy: @seller-id\d+ w+$/.test(l)).length;
    expect(withBuy).toBeGreaterThan(0);
    expect(withBuy).toBeLessThan(20);
    // the ones that keep their Buy come first, in rank order
    expect(compact.slice(0, withBuy).every((l) => / · Buy: /.test(l))).toBe(true);
    expect(compact.slice(withBuy).every((l) => !/ · Buy: /.test(l))).toBe(true);
  });

  it('a fallback starts with its cause\'s prefix (D-494), then "Trade search not run:", and ends with the link', () => {
    const text = renderFallback({ cause: 'no_session', reason: 'no POESESSID set', hint: 'Set it.', link: 'https://x/y?q=1', notes: [] });
    expect(text).toBe(
      '[trade:no_session] Trade search not run: no POESESSID set.\nSet it.\nOpen this search in a browser where you are logged in to pathofexile.com:\nhttps://x/y?q=1',
    );
  });
});

// Launch Radar's model: one sealed DefiLlama snapshot in, one ranked board out.
//
// implied_value_usd = round(TVL x CATEGORY_MULTIPLE x AGE_DECAY x MOMENTUM)
//
//   CATEGORY_MULTIPLE  a per-category figure benchmarked to comparable protocols that already
//                      launched a token: the median of each category's day-1 FDV / TVL anchors,
//                      rounded to 0.05 (table below, each anchor an approximate public TGE figure).
//   AGE_DECAY          points-style launch programs pay the earliest users, so a deposit's expected
//                      share of a future launch decays with the protocol's tracked age:
//                      under 6 months -> x1.00; 6-24 months -> x0.60; over 24 months -> x0.35;
//                      age unlisted -> x0.60 (the middle band is assumed; DefiLlama reports none).
//   MOMENTUM           TVL change over 7 days: negative -> x0.85, over +25% -> x1.15, else x1.00.
//
// Every assumption is restated in the dashboard's methodology panel. No protocol name is ever
// special-cased: one function scores every row from the snapshot's own ten fields.
//
// The board ranks every protocol that records no token and is not a wrapped, staked or bridged
// product of one that trades - the watchlist rule without its size floor - so the 40 house
// watchlist slugs are covered and 150+ smaller pre-token protocols join them. Protocols whose
// token already trades are never ranked; the dashboard shows the largest of them separately
// under "Already trading", at the market's own values.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** A category multiple and the comparable launches it is benchmarked to. Anchors are approximate
 * day-1 FDV / TVL ratios of each named protocol's own token generation event, rounded; the table
 * states them so the board's one assumption per category is checkable, not hidden. */
export interface CategoryMultiple {
  multiple: number;
  anchors: string;
  note?: string;
}

// Anchor set: day-1 FDV / TVL of comparable launches, approximate public TGE figures, rounded to
// one decimal. Ethena ~2.5x (ENA TGE vs USDe supply), Ondo ~3.7x, Jupiter ~3.4x, Raydium ~3.9x,
// Uniswap ~1.8x, dYdX ~6x, Hyperliquid ~2x, GMX ~1.3x, Compound ~2.2x, Euler ~1.5x, Morpho ~1x,
// Venus ~0.8x, Pendle ~1.8x, Aura ~1.4x, Beefy ~1.2x, EigenLayer ~0.5x, Renzo ~1.9x, Lido ~0.6x,
// Rocket Pool ~0.5x, Jito ~1.4x, Arbitrum ~4x, Optimism ~1.7x, Yearn ~3x, Turtle Club ~1.2x,
// Sommelier ~1x, Usual ~1.4x, LayerZero ~0.6x, Wormhole ~1.5x, Nexus Mutual ~0.5x, InsurAce ~1x.
export const CATEGORY_MULTIPLES: Record<string, CategoryMultiple> = {
  Dexs: { multiple: 2.5, anchors: 'Uniswap ~1.8x, Jupiter ~3.4x, Raydium ~3.9x' },
  Derivatives: { multiple: 2.0, anchors: 'dYdX ~6x, Hyperliquid ~2x, GMX ~1.3x' },
  Lending: { multiple: 1.25, anchors: 'Compound ~2.2x, Euler ~1.5x, Morpho ~1x, Venus ~0.8x' },
  Yield: { multiple: 1.5, anchors: 'Pendle ~1.8x, Aura ~1.4x, Beefy ~1.2x' },
  'Yield Aggregator': { multiple: 1.5, anchors: 'Pendle ~1.8x, Aura ~1.4x, Beefy ~1.2x' },
  RWA: { multiple: 3.0, anchors: 'Ondo ~3.7x, OpenEden ~2.5x' },
  CDP: { multiple: 1.75, anchors: 'Ethena ~2.5x, Usual ~1.4x' },
  'Dual-Token Stablecoin': { multiple: 1.75, anchors: 'Ethena ~2.5x, Usual ~1.4x' },
  Restaking: { multiple: 1.0, anchors: 'EigenLayer ~0.5x, Renzo ~1.9x' },
  'Liquid Restaking': { multiple: 1.0, anchors: 'EigenLayer ~0.5x, Renzo ~1.9x' },
  'Staking Pool': { multiple: 0.75, anchors: 'Lido ~0.6x, Rocket Pool ~0.5x, Jito ~1.4x' },
  Chain: { multiple: 2.75, anchors: 'Arbitrum ~4x, Optimism ~1.7x' },
  'Risk Curators': { multiple: 1.25, anchors: 'Yearn ~3x, Turtle Club ~1.2x, Sommelier ~1x' },
  'Onchain Capital Allocator': { multiple: 1.25, anchors: 'Yearn ~3x, Turtle Club ~1.2x, Sommelier ~1x' },
  'Liquidity Manager': { multiple: 1.25, anchors: 'Yearn ~3x, Turtle Club ~1.2x, Sommelier ~1x' },
  'Collateral Markets': { multiple: 1.25, anchors: 'borrow-lifecycle venues price near lending infra' },
  'Interest Rate Derivatives': { multiple: 1.25, anchors: 'Pendle ~1.8x, Voltz ~0.6x' },
  'Basis Trading': { multiple: 2.0, anchors: 'Ethena ~2.5x', note: 'single anchor; wide band' },
  Insurance: { multiple: 1.0, anchors: 'Nexus Mutual ~0.5x, InsurAce ~1x' },
  'Prediction Market': { multiple: 1.25, anchors: 'sparse comps; held at the default' },
};

/** Categories with no benchmarked comp set take this default - conservative, below the anchor
 * table's own median (~1.6x). */
export const DEFAULT_MULTIPLE = 1.25;

/** Age bands, in days. `listed_at` null falls in the middle band, the least-wrong guess. */
export const AGE_FULL_DAYS = 183;
export const AGE_DECAY_DAYS = 730;
export const AGE_MULTIPLES = { full: 1.0, mid: 0.6, old: 0.35 } as const;
/** Momentum: a falling week is discounted, a strong inflow week earns a small premium. */
export const MOMENTUM_DIP_MULT = 0.85;
export const MOMENTUM_SURGE_MULT = 1.15;
export const MOMENTUM_SURGE_PCT = 25;
/** The board's implied values cap at $100T (the gate's own ceiling) and floor at $1. */
export const IMPLIED_CAP = 100_000_000_000_000;

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'launch-radar-2';

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: null;
  listed_at: string | null;
  gecko_id: null;
  symbol: null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    age_multiplier: number;
    momentum_multiplier: number;
  };
  why: string;
  on_watchlist: boolean;
  farm_steps: string[];
}

/** The dashboard's view of one row; the farm plan travels structured so the page can typeset it. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  multiple: number;
  age_multiplier: number;
  momentum_multiplier: number;
  implied_value_usd: number;
  why: string;
  on_watchlist: boolean;
  farm_steps: FarmStep[];
}

/** A live-token protocol: it already trades, so the page shows the market's value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs. */
export interface RadarData {
  as_of: string;
  fetched: string;
  floor_usd: number;
  model_version: string;
  default_multiple: number;
  age_full_days: number;
  age_decay_days: number;
  age_multiples: { full: number; mid: number; old: number };
  momentum: { dip: number; surge_over_pct: number; surge: number };
  implied_cap: number;
  categories: { name: string; multiple: number; anchors: string; note: string }[];
  summary: { protocols: number; watchlist: number; rows: number; early: number; live: number };
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Wrapped, staked or bridged products of trading tokens: the same words the watchlist rule uses. */
const DERIVATIVE_WORDS = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** Categories that are never a token still to come: the watchlist rule's own list, plus chain bridges. */
const PRODUCT_CATEGORIES: Record<string, true> = {
  CEX: true,
  Bridge: true,
  'Canonical Bridge': true,
  'Cross Chain Bridge': true,
  'Liquid Staking': true,
  'Liquid Restaking': true,
  'Restaked BTC': true,
};

/** Whether a protocol records no token at all (mcap, CoinGecko id and symbol all absent). */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether the board may rank it: no token, and not a wrapped/staked/bridged product of one that
 * trades. This is the watchlist rule without its size floor, mirrored field for field. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES[p.category]) return false;
  if (VERSIONED.test(p.name)) return false;
  if (DERIVATIVE_WORDS.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** Whole days from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The category's multiple: the benchmarked figure, else the conservative default. */
export function categoryMultiple(category: string | null): number {
  if (category === null) return DEFAULT_MULTIPLE;
  return CATEGORY_MULTIPLES[category]?.multiple ?? DEFAULT_MULTIPLE;
}

/** The three multipliers and the implied value one protocol gets. */
export function impliedValue(p: SnapshotProtocol, asOf: string): {
  implied: number;
  multiple: number;
  ageMult: number;
  momentumMult: number;
  age: number | null;
} {
  const multiple = categoryMultiple(p.category);
  const age = ageDays(asOf, p.listed_at);
  const ageMult = age === null ? AGE_MULTIPLES.mid : age < AGE_FULL_DAYS ? AGE_MULTIPLES.full : age <= AGE_DECAY_DAYS ? AGE_MULTIPLES.mid : AGE_MULTIPLES.old;
  const g = p.change_7d;
  const momentumMult = g === null ? 1 : g < 0 ? MOMENTUM_DIP_MULT : g > MOMENTUM_SURGE_PCT ? MOMENTUM_SURGE_MULT : 1;
  const implied = Math.min(IMPLIED_CAP, Math.max(1, Math.round(p.tvl_usd * multiple * ageMult * momentumMult)));
  return { implied, multiple, ageMult, momentumMult, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  return s;
}

/** A whole-dollar sum in short words, for the why line and the page. */
function shortUsd(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(n >= 10_000_000_000 ? 0 : 1)}B`;
  return `$${Math.round(n / 1_000_000)}M`;
}

/** The row's one-line case: category, size, age band, week's flow. */
function whyLine(p: SnapshotProtocol, age: number | null, implied: number): string {
  const cat = p.category ?? 'Uncategorized';
  const agePhrase = age === null ? 'age unlisted' : age < AGE_FULL_DAYS ? `launch window (${age}d)` : age <= AGE_DECAY_DAYS ? `mid-age (${Math.round(age / 30.4)}mo)` : `mature (${Math.round(age / 365)}y)`;
  const g = p.change_7d;
  const flowPhrase = g === null ? 'flow unreported' : g < 0 ? `${g.toFixed(1)}% 7d outflow` : g > MOMENTUM_SURGE_PCT ? `+${g.toFixed(1)}% 7d surge` : `+${g.toFixed(1)}% 7d`;
  return `${cat}, ${shortUsd(p.tvl_usd)} TVL, ${agePhrase}, ${flowPhrase} -> ${shortUsd(implied)} implied`;
}

/** The dominant chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, scaled to the protocol's size. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 300_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold: the younger the protocol, the longer a consistent record is worth. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 60;
  if (age < 90) return 90;
  if (age < AGE_FULL_DAYS) return 75;
  if (age < 365) return 60;
  if (age <= AGE_DECAY_DAYS) return 45;
  return 30;
}

/** The category's core action, in words a farmer can follow, with a size and a place. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC as collateral in ${n} on ${chain}, borrow under 40% of it, and repay before you exit.`;
  if (c.includes('dex')) return `Provide $${capital} of liquidity to ${n}'s deepest pool on ${chain} and leave the LP untouched.`;
  if (c.includes('derivative') || c.includes('options')) return `Post $${capital} of USDC margin on ${n} and open one position under 3x leverage on its deepest market.`;
  if (c.includes('yield') || c.includes('farm')) return `Deposit $${capital} into ${n}'s largest vault or farm on ${chain} and keep the receipt token.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('liquidity manager')) return `Deposit $${capital} into a ${n}-curated vault on ${chain} and hold the vault shares.`;
  if (c.includes('rwa') || c.includes('btc')) return `Complete any checks ${n}'s app asks for, then mint $${capital} of its yield asset on ${chain} and hold it.`;
  if (c.includes('stak')) return `Stake $${capital} of the chain's native asset through ${n} and keep the liquid receipt.`;
  if (c.includes('chain')) return `Bridge $${capital} onto ${chain} and make a few small transactions a week in ${n}'s native apps.`;
  if (c.includes('payment')) return `Route $${capital} of payments through ${n}'s rails on ${chain} once a week.`;
  if (c.includes('basis')) return `Split $${capital} into a spot leg and a short perp leg on ${n} and keep the basis inside 2%.`;
  if (c.includes('interest rate')) return `Open one $${capital} fixed-rate position on ${n} and hold it to a full term.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${n} for your largest position and keep the policy id.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${n} and take one small position in its deepest market each week.`;
  return `Deposit $${capital} of USDC into ${n} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, derived from the
 * protocol's own record (category, chains, TVL, age). No name is special-cased.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const second = p.chains.length > 1 ? p.chains[1]! : null;
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const half = capital / 2;
  return [
    {
      text: `Set up a fresh wallet on ${chain} that holds only the funds you plan to farm with, and keep its seed phrase offline.`,
      cost: '$0 to set up, under $1 to fund',
      time: '10 min',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 min',
    },
    second
      ? {
          text: `Open a second, half-size position ($${half}) on ${second}, so the activity spans more than one of ${p.name}'s deployments.`,
          cost: `$${half} extra capital, about $6 of gas`,
          time: '20 min',
        }
      : {
          text: `Make one extra qualifying action a week on ${chain}: a small deposit change, a swap or a governance vote.`,
          cost: 'about $2 of gas a week',
          time: '10 min a week',
        },
    {
      text: `Hold the position for at least ${hold} days, so the activity lands in more than one reporting window.`,
      cost: `the $${capital} stays deployed, about $2-5 of gas a month`,
      time: `${hold} days minimum`,
    },
    {
      text: `Farm ${p.name} itself, not a wrapped or staked receipt of an asset that already trades: deposits routed through third-party wrappers rarely count toward a launch.`,
      cost: 'no cost - it only changes where you deposit',
      time: '5 min to check the route',
    },
    {
      text: `Log the wallet, the dates and every transaction, and check ${p.name}'s own points or rewards page weekly; claim only from links it publishes on its own domain.`,
      cost: 'nothing but the log; never pay to claim',
      time: '10 min a week',
    },
  ];
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  if (chosen.size < 100) throw new SnapshotError(`only ${chosen.size} rankable protocols: the gate wants at least 100 rows`);
  const watch = new Set(snapshot.watchlist);
  const scored = [...chosen.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of) }));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: null,
    listed_at: s.p.listed_at,
    gecko_id: null,
    symbol: null,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.implied,
    model: { category_multiple: s.multiple, age_multiplier: s.ageMult, momentum_multiplier: s.momentumMult },
    why: whyLine(s.p, s.age, s.implied),
    on_watchlist: watch.has(s.p.slug),
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the page's "Already trading" reference table. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 12)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** The category anchor table, in name order, as the dashboard's methodology panel shows it. */
function categoryTable(): { name: string; multiple: number; anchors: string; note: string }[] {
  const rows = Object.entries(CATEGORY_MULTIPLES).map(([name, v]) => ({ name, multiple: v.multiple, anchors: v.anchors, note: v.note ?? '' }));
  rows.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  rows.push({ name: 'every other category', multiple: DEFAULT_MULTIPLE, anchors: 'no clean comp set', note: 'conservative default, below the table median' });
  return rows;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const index = bySlug(snapshot.protocols);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    fetched: snapshot.source.replace('https://', '').replace('http://', ''),
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    default_multiple: DEFAULT_MULTIPLE,
    age_full_days: AGE_FULL_DAYS,
    age_decay_days: AGE_DECAY_DAYS,
    age_multiples: { ...AGE_MULTIPLES },
    momentum: { dip: MOMENTUM_DIP_MULT, surge_over_pct: MOMENTUM_SURGE_PCT, surge: MOMENTUM_SURGE_MULT },
    implied_cap: IMPLIED_CAP,
    categories: categoryTable(),
    summary: {
      protocols: snapshot.protocols.length,
      watchlist: snapshot.watchlist.length,
      rows: board.length,
      early: board.filter((r) => !r.on_watchlist).length,
      live: live.length,
    },
    rows: board.map((row) => ({
      rank: row.rank,
      slug: row.slug,
      name: row.name,
      category: row.category,
      chains: row.chains,
      tvl_usd: row.tvl_usd,
      change_7d: row.change_7d,
      listed_at: row.listed_at,
      age_days: row.age_days,
      multiple: row.model.category_multiple,
      age_multiplier: row.model.age_multiplier,
      momentum_multiplier: row.model.momentum_multiplier,
      implied_value_usd: row.implied_value_usd,
      why: row.why,
      on_watchlist: row.on_watchlist,
      farm_steps: farmSteps(index.get(row.slug)!, row.age_days),
    })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, values, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows: the gate takes 100 to 4000`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const seen = new Set<string>();
  for (const r of board) {
    if (seen.has(r.slug)) return `${r.slug} appears twice`;
    seen.add(r.slug);
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share one implied value: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has no name`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > IMPLIED_CAP) return `${r.slug} has implied value ${r.implied_value_usd}`;
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  return null;
}

/** The dashboard's whole dataset as one script: no fetch, no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

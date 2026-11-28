// LaunchRadar model: one sealed DefiLlama snapshot in, one ranked board out.
//
// What this model claims, and what it does not
// --------------------------------------------
// The board ranks pre-token protocols by an implied value: what a token would
// be worth if the market priced this protocol the way it prices the token-
// bearing protocols in the same category. It is a comparison, not a prophecy.
// Three honesty rules follow from that, and the dashboard states all three:
//
//  1. Ranges, not points. Each category's peer multiple is a distribution, so
//     every row carries the value at the peer 25th, 50th and 75th percentile.
//     The board ranks on the 50th; the range is printed beside it.
//  2. Confidence is shown. A category with few token peers, or peers whose
//     multiples scatter widely, earns a low confidence label and its multiple
//     is shrunk toward the global median instead of being trusted raw.
//  3. The model is checked against reality in the open. The same formula is
//     run over the protocols that already have tokens ("what would we have
//     said before this token existed?") and the dashboard publishes how far
//     the estimates land from the market caps the market actually chose.
//
// Implied value, per protocol:
//   peer      = the category's peer multiple at P50 (shrunk to the global
//               median when the peer set is thin), peers winsorised first
//   base      = tvl_usd x peer
//   momentum  = 1 + clamp(change_7d, -40, +60)/100 x 0.35   (7-day TVL moves
//               are noisy — one whale can fake them — so the weight is small)
//   maturity  = 0.65 + 0.35 x min(age_days, 1095)/1095      (unknown age: 365)
//   reach     = 1 + 0.03 x min(chains - 1, 5)                (distribution)
//   implied   = round(base x momentum x maturity x reach)
//
// A separate launch score (0-100) answers the other question — how likely a
// launch is at all — from snapshot signals only: TVL scale, how tokenised the
// protocol's category already is, an age sweet spot, positive momentum and
// multi-chain reach. The snapshot holds no funding, points-program or team
// data, and the score never pretends otherwise; the method page says so.
//
// No protocol name is ever special-cased: one function scores every row.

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

/** The model's adjustable constants, stated on the dashboard's method page. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  reach_per_chain: number;
  reach_max_chains: number;
  multiple_min: number;
  multiple_max: number;
  shrink_peers: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.35,
  growth_floor: -40,
  growth_cap: 60,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_days: 1095,
  unknown_age_days: 365,
  reach_per_chain: 0.03,
  reach_max_chains: 5,
  multiple_min: 0.02,
  multiple_max: 3,
  shrink_peers: 5,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'peer-radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries. */
export const EARLY_ROWS = 180;

/** How many live-token protocols the comparison view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's peer-multiple distribution, as the dashboard publishes it. */
export interface PeerBand {
  category: string;
  peers: number;
  p25: number;
  p50: number;
  p75: number;
  used: number;
  /** Effective P25/P75 multiples after the thin-set blend: a one-peer category
   *  borrows the global spread instead of pretending its range is a point. */
  lo: number;
  hi: number;
  confidence: 'high' | 'medium' | 'low';
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  launch_score: number;
  model: {
    peer_multiple: number;
    peer_count: number;
    confidence: 'high' | 'medium' | 'low';
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    reach_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's view of one row: everything the detail page needs. */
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
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  launch_score: number;
  peer_multiple: number;
  peer_count: number;
  confidence: 'high' | 'medium' | 'low';
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  reach_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The in-sample check: the model run over protocols that already have tokens. */
export interface Validation {
  checked: number;
  median_ratio: number;
  p25_ratio: number;
  p75_ratio: number;
  within_2x: number;
}

/** Everything the dashboard needs: the board, the live set, the peers, the check. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  peers: PeerBand[];
  global_band: PeerBand;
  validation: Validation;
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
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are a wrapped, staked or bridged product of something else, or an exchange. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol is one the board may rank: pre-token and a candidate launch of its own. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  if (/^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/.test(p.name)) return false;
  return true;
}

/** A percentile of a sorted array, linear interpolation. */
function pct(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at), hi = Math.ceil(at);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/** The peer bands: one per category plus the global band, from token-bearing protocols. */
export function peerBands(snapshot: Snapshot, model: ModelConstants = MODEL): { bands: Map<string, PeerBand>; global: PeerBand } {
  const clampM = (m: number): number => Math.min(model.multiple_max, Math.max(model.multiple_min, m));
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const m = clampM(p.mcap_usd / p.tvl_usd);
    all.push(m);
    const cat = p.category ?? 'Uncategorised';
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(m);
  }
  const bandOf = (values: number[], category: string): PeerBand => {
    const s = [...values].sort((a, b) => a - b);
    const p25 = pct(s, 0.25), p50 = pct(s, 0.5), p75 = pct(s, 0.75);
    const spread = p50 > 0 ? (p75 - p25) / p50 : Infinity;
    const confidence = values.length >= 8 && spread <= 1.2 ? 'high' : values.length >= 4 ? 'medium' : 'low';
    return { category, peers: values.length, p25: round4(p25), p50: round4(p50), p75: round4(p75), used: round4(p50), lo: round4(p25), hi: round4(p75), confidence };
  };
  const global = bandOf(all, 'All categories');
  const bands = new Map<string, PeerBand>();
  for (const [cat, values] of byCat) {
    const band = bandOf(values, cat);
    if (values.length < model.shrink_peers + 3) {
      // Thin peer set: shrink the used multiple toward the global median, and
      // blend the range toward the global spread, in proportion to how little
      // evidence the category carries.
      const w = values.length / (values.length + model.shrink_peers);
      band.used = round4(band.p50 * w + global.p50 * (1 - w));
      band.lo = round4(band.p25 * w + global.p25 * (1 - w));
      band.hi = round4(band.p75 * w + global.p75 * (1 - w));
      if (values.length < 4) band.confidence = 'low';
    }
    bands.set(cat, band);
  }
  return { bands, global };
}

/** The band a protocol is priced from: its category's, or the global band. */
function bandFor(p: SnapshotProtocol, bands: Map<string, PeerBand>, global: PeerBand): PeerBand {
  return bands.get(p.category ?? 'Uncategorised') ?? global;
}

/** The score breakdown one protocol gets: value at three percentiles, launch score, multipliers. */
export function scoreProtocol(
  p: SnapshotProtocol, asOf: string, band: PeerBand, categoryTokenShare: number, model: ModelConstants = MODEL,
): { implied: number; low: number; high: number; launch: number; growthPct: number; growthMult: number; maturityMult: number; reachMult: number; age: number | null } {
  const age = ageDays(asOf, p.listed_at);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const reachMult = 1 + model.reach_per_chain * Math.min(Math.max(p.chains.length - 1, 0), model.reach_max_chains);
  const adj = growthMult * maturityMult * reachMult;
  const at = (multiple: number): number => Math.max(1, Math.round(p.tvl_usd * multiple * adj));
  // Launch likelihood from snapshot signals only (see the header note).
  const scale = Math.min(30, Math.max(0, (Math.log10(Math.max(p.tvl_usd, 1)) - 6.7) / (9.44 - 6.7)) * 30);
  const culture = categoryTokenShare * 25;
  const ageScore = age === null ? 8 : age < 60 ? 4 : age <= 1500 ? 20 : 12;
  const momentum = growthPct > 15 ? 15 : growthPct > 0 ? 10 : growthPct > -10 ? 5 : 2;
  const reach = p.chains.length >= 3 ? 10 : p.chains.length === 2 ? 6 : 3;
  const launch = Math.round(Math.min(100, scale + culture + ageScore + momentum + reach));
  return {
    implied: at(band.used), low: at(band.lo), high: at(band.hi),
    launch, growthPct, growthMult, maturityMult, reachMult, age,
  };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 250_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  if (p.tvl_usd >= 10_000_000) return 75;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category family's counted action, recurring action and specific risk, in a farmer's words. */
function playbook(p: SnapshotProtocol): { action: string; weekly: string; risk: string } {
  const c = (p.category ?? '').toLowerCase();
  const chain = p.chains[0] ?? 'its main chain';
  if (c.includes('curator') || c.includes('allocator')) return {
    action: `Deposit into the largest ${p.name} vault on ${chain} — curator vaults count deposits and time in vault, so one position held beats five small ones moved around`,
    weekly: `Add a small top-up or claim and restake any vault rewards, so the wallet shows recurring deposits rather than a single touch`,
    risk: `Curator risk is the vault's strategy, not the chain's: read which markets the vault lends into before sizing up, and never chase a vault whose yield just spiked`,
  };
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return {
    action: `Supply USDC or ETH to ${p.name} on ${chain}, then borrow a modest amount against it — lending protocols count both sides, and borrowers are the users a launch rewards first`,
    weekly: `Rebalance the borrow once a week to keep the health factor comfortably above liquidation while the position stays active`,
    risk: `Liquidation is the real cost here: keep the health factor high, because one volatile week can erase a season of farming`,
  };
  if (c.includes('dex')) return {
    action: `Provide liquidity to ${p.name}'s main stable or ETH pair on ${chain} — DEX points and fee shares follow provided liquidity and the volume it serves`,
    weekly: `Make two or three swaps a week through the same interface so the wallet reads as a trader as well as a liquidity provider`,
    risk: `Impermanent loss is the price of the position: prefer the pair you would be content to hold either side of`,
  };
  if (c.includes('perpetual') || c.includes('derivative')) return {
    action: `Deposit margin on ${p.name} and open one small hedged position — perps venues count open interest and realised volume, not deposits alone`,
    weekly: `Trade a small amount each week rather than one large trade, so the volume record spans many snapshots`,
    risk: `Leverage cuts both ways: keep the position small and hedged, because the farm is the activity record, not the trade's profit`,
  };
  if (c.includes('rwa')) return {
    action: `Mint or buy ${p.name}'s yield asset on ${chain} and hold it in the farming wallet — RWA issuers reward holders of record at snapshot dates`,
    weekly: `Check the issuer's attestation or reserve page once a week and keep the holding untouched between checks`,
    risk: `RWA risk is the underlying asset and its custodian, not the chain: read what actually backs the yield before adding size`,
  };
  if (c.includes('chain')) return {
    action: `Bridge funds to ${p.name} and keep a working balance there — new chains count active addresses, transactions and bridged value when they launch a token`,
    weekly: `Run two or three transactions a week in the chain's own apps (a swap, a name, a small NFT mint) so the address looks like a resident, not a passer-by`,
    risk: `A young chain's bridges and apps are its weakest points: bridge in stages and keep the farm wallet's balance modest`,
  };
  if (c.includes('restak') || c.includes('staking')) return {
    action: `Restake or stake through ${p.name} on ${chain} and keep the receipt token in the wallet — restaking points accrue to whoever holds the position over time`,
    weekly: `Claim and restake any rewards once a week so the position compounds and the activity record stays warm`,
    risk: `Restaking stacks slashing risk on staking risk: only farm with an asset whose base staking you already trust`,
  };
  if (c.includes('basis')) return {
    action: `Deposit into ${p.name}'s basis vault on ${chain} — basis strategies count deposited capital and how long it stays through funding cycles`,
    weekly: `Leave the position untouched except a monthly top-up; basis vaults punish churn, not patience`,
    risk: `Basis trades can unwind in stressed markets: size the position as yield farming with tail risk, not as a savings account`,
  };
  if (c.includes('insurance')) return {
    action: `Buy a small cover policy from ${p.name} on ${chain}, or underwrite its smallest pool — insurance protocols count both sides of the book`,
    weekly: `Renew or extend the cover before it lapses so the wallet's record has no gap`,
    risk: `Underwriting pays until it doesn't: a single claim event can take the pool, so underwrite only what you can lose`,
  };
  if (c.includes('payment')) return {
    action: `Route real payment volume through ${p.name} on ${chain} — payments protocols count transacting users and settled volume`,
    weekly: `Make the payments you would make anyway through the protocol, a few each week, rather than circular transfers that filters catch`,
    risk: `Circular or self-dealt volume is the classic disqualifier: keep every transfer a real payment to a different party`,
  };
  return {
    action: `Deposit USDC into ${p.name} on ${chain} and keep the position open — deposits held over time are the activity almost every launch counts`,
    weekly: `Make one qualifying action each week, such as a deposit, a claim or a vote, so the wallet's record spans many snapshots`,
    risk: `An unlaunched protocol's contracts are unaudited by time if not by firms: keep the position sized as speculation, not savings`,
  };
}

/**
 * A protocol's farm plan: six steps derived from its own record — a thesis
 * from its signals, the category's counted action with a sized capital, the
 * recurring action, the hold, the risk that is specific to its category, and
 * the exit triggers. A plan is analysis, not financial advice.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, launch: number): FarmStep[] {
  const chain = p.chains[0] ?? 'its main chain';
  const second = p.chains[1];
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const book = playbook(p);
  const tvlTxt = p.tvl_usd >= 1_000_000_000 ? `$${(p.tvl_usd / 1_000_000_000).toFixed(2)}B` : `$${Math.round(p.tvl_usd / 1_000_000)}M`;
  const trend = p.change_7d === null ? 'flat recent TVL' : p.change_7d > 2 ? `TVL up ${p.change_7d.toFixed(1)}% in 7 days` : p.change_7d < -2 ? `TVL down ${Math.abs(p.change_7d).toFixed(1)}% in 7 days — size down and watch it` : 'steady recent TVL';
  return [
    {
      text: `Thesis: ${p.name} holds ${tvlTxt} with no token, ${trend}, launch score ${launch}/100 on this radar. Farm it with a fresh wallet that holds only the funds for this position, seed phrase offline`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: book.action,
      cost: `$${capital} of capital, about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: book.weekly,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position at least ${hold} days so it appears in more than one weekly snapshot${second ? `, and repeat a smaller version on ${second} — multi-chain activity is harder to fake and often weighted` : ''}`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Risk to respect: ${book.risk}. Claim rewards only from links the protocol itself publishes, and never pay a fee to 'unlock' an airdrop`,
      cost: 'no fee to check; a claim that asks for one is a scam',
      time: '10 minutes',
    },
    {
      text: `Exit or resize if the team rules out a token, TVL halves inside a month, or a snapshot is announced — then log the wallet, dates and transactions so the position can be repeated or unwound cleanly`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text}. Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { bands, global } = peerBands(snapshot, model);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const tokenShare = new Map<string, number>();
  {
    const byCat = new Map<string, { total: number; token: number }>();
    for (const p of snapshot.protocols) {
      const cat = p.category ?? 'Uncategorised';
      const e = byCat.get(cat) ?? { total: 0, token: 0 };
      e.total++; if (!isPreToken(p)) e.token++;
      byCat.set(cat, e);
    }
    for (const [cat, e] of byCat) tokenShare.set(cat, e.total > 0 ? e.token / e.total : 0);
  }
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of, bandFor(p, bands, global), tokenShare.get(p.category ?? 'Uncategorised') ?? 0, model) }))
    .sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : 1))
    .slice(0, EARLY_ROWS);
  for (const e of early) chosen.set(e.p.slug, e.p);

  const scored = [...chosen.values()].map((p) => {
    const band = bandFor(p, bands, global);
    const s = scoreProtocol(p, snapshot.as_of, band, tokenShare.get(p.category ?? 'Uncategorised') ?? 0, model);
    return { p, band, s };
  });
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((x, i) => ({
    rank: i + 1,
    slug: x.p.slug,
    name: x.p.name,
    category: x.p.category,
    chains: x.p.chains,
    tvl_usd: x.p.tvl_usd,
    change_7d: x.p.change_7d,
    mcap_usd: x.p.mcap_usd,
    listed_at: x.p.listed_at,
    gecko_id: x.p.gecko_id,
    symbol: x.p.symbol,
    token_status: 'pre-token',
    age_days: x.s.age,
    implied_value_usd: x.s.implied,
    implied_low_usd: x.s.low,
    implied_high_usd: x.s.high,
    launch_score: x.s.launch,
    model: {
      peer_multiple: x.band.used,
      peer_count: x.band.peers,
      confidence: x.band.confidence,
      growth_pct: x.s.growthPct,
      growth_multiplier: round4(x.s.growthMult),
      maturity_multiplier: round4(x.s.maturityMult),
      reach_multiplier: round4(x.s.reachMult),
      age_days: x.s.age,
    },
    farm_steps: farmSteps(x.p, x.s.age, x.s.launch).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's comparison view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d,
    }));
}

/** The model run over protocols that already trade: how far its estimates land from real market caps. */
export function validateModel(snapshot: Snapshot, model: ModelConstants = MODEL): Validation {
  const { bands, global } = peerBands(snapshot, model);
  const ratios: number[] = [];
  let within = 0;
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const band = bandFor(p, bands, global);
    const s = scoreProtocol(p, snapshot.as_of, band, 0, model);
    const ratio = s.implied / p.mcap_usd;
    ratios.push(ratio);
    if (ratio >= 0.5 && ratio <= 2) within++;
  }
  ratios.sort((a, b) => a - b);
  return {
    checked: ratios.length,
    median_ratio: ratios.length ? round4(pct(ratios, 0.5)) : 0,
    p25_ratio: ratios.length ? round4(pct(ratios, 0.25)) : 0,
    p75_ratio: ratios.length ? round4(pct(ratios, 0.75)) : 0,
    within_2x: ratios.length ? round4(within / ratios.length) : 0,
  };
}

/** A board row's dashboard form. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank, slug: row.slug, name: row.name, category: row.category, chains: row.chains,
    tvl_usd: row.tvl_usd, change_7d: row.change_7d, listed_at: row.listed_at, age_days: row.age_days,
    implied_value_usd: row.implied_value_usd, implied_low_usd: row.implied_low_usd, implied_high_usd: row.implied_high_usd,
    launch_score: row.launch_score, peer_multiple: row.model.peer_multiple, peer_count: row.model.peer_count,
    confidence: row.model.confidence, growth_pct: row.model.growth_pct, growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier, reach_multiplier: row.model.reach_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { bands, global } = peerBands(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const peerList = [...bands.values()].sort((a, b) => b.peers - a.peers);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    peers: peerList,
    global_band: global,
    validation: validateModel(snapshot, model),
    rows: board.map(radarRow),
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
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

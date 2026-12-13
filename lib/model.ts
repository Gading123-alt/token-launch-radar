// TOKEN LAUNCH RADAR — valuation model.
//
// Question: what would a protocol's token be worth if it issued one
// today, with its record exactly as the sealed snapshot shows it?
// Answer: price it like the market already prices its neighbours.
//
// 1. Comparable set: every snapshot protocol that records a token with
//    a market cap and at least $5M TVL. For each, ratio = mcap / TVL.
// 2. Category multiple: the median ratio of the protocol's category,
//    shrunk toward the global median by comp count (a category with
//    two comps does not get to dictate; a category with none, like
//    Risk Curators, inherits the global multiple and says so).
// 3. Adjustments, each small and signed: 7-day TVL momentum, chain
//    breadth, listing age, and a size damper so a $2.7B curator is not
//    priced like a $70M one. Every factor is printed on the board —
//    the model shows its work or it is just a ranking with makeup on.
export interface Protocol {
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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  watchlist: boolean;
  multiple: number;
  comp_count: number;
  confidence: 'high' | 'medium' | 'low';
  factors: { momentum: number; breadth: number; age: number; size: number };
  thesis: string;
}

const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking',
  'Restaked BTC', 'CEX',
]);
const EXCHANGE_PREFIXES = [
  'binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini',
];

export function recordsNoToken(p: Protocol): boolean {
  return !p.gecko_id && !p.symbol;
}

// The watchlist rule, minus the $50M floor: the floor is a watchlist,
// never a ceiling, and the early protocols below it are exactly what a
// radar exists to find. Wrapped/staked products of tokens that already
// trade stay off the board — farming them farms somebody else's token.
export function boardEligible(p: Protocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.tvl_usd < 5_000_000) return false;
  if (p.category && EXCLUDED_CATEGORIES.has(p.category)) return false;
  const name = p.name.toLowerCase();
  if (/\b(wrapped|staked|staking)\b/.test(name)) return false;
  if (/\s(v\d+|\d+\.0)$/i.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some(prefix => name.startsWith(prefix))) return false;
  return true;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface CategoryMultiple {
  category: string;
  comps: number;
  raw_median: number | null;
  multiple: number;
  comp_names: string[];
}

export function categoryMultiples(snapshot: Snapshot): {
  global: number;
  byCategory: Map<string, CategoryMultiple>;
} {
  const comps = snapshot.protocols.filter(
    p => p.mcap_usd && p.mcap_usd > 0 && p.tvl_usd >= 5_000_000);
  // Winsorise each neighbour's ratio: a tiny-TVL protocol with a big
  // token (ratio 3x+) is a governance premium, not a pricing rule for
  // a $2.7B curator, and one such comp must not set a category.
  const ratio = (p: Protocol) =>
    Math.max(0.01, Math.min(1.25, (p.mcap_usd as number) / p.tvl_usd));
  const global = median(comps.map(ratio));
  const grouped = new Map<string, Protocol[]>();
  for (const p of comps) {
    const cat = p.category ?? 'Uncategorised';
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat)!.push(p);
  }
  const byCategory = new Map<string, CategoryMultiple>();
  for (const [category, members] of grouped) {
    const raw = median(members.map(ratio));
    // Shrinkage: log-space blend with the global median, weight 6.
    const n = members.length;
    const multiple = Math.exp((n * Math.log(raw) + 6 * Math.log(global)) / (n + 6));
    byCategory.set(category, {
      category, comps: n, raw_median: raw, multiple,
      comp_names: members
        .sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number))
        .slice(0, 4).map(p => p.name),
    });
  }
  return { global, byCategory };
}

function ageYears(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const ms = Date.parse(asOf) - Date.parse(listedAt);
  return Number.isFinite(ms) ? ms / (365.25 * 24 * 3600 * 1000) : null;
}

export function impliedValue(
  p: Protocol,
  multiples: { global: number; byCategory: Map<string, CategoryMultiple> },
  asOf: string,
): { value: number; multiple: number; comps: number; factors: BoardRow['factors'] } {
  const cat = p.category ?? 'Uncategorised';
  const entry = multiples.byCategory.get(cat);
  const multiple = entry ? entry.multiple : multiples.global;
  const comps = entry ? entry.comps : 0;
  const momentum = 1 + Math.max(-20, Math.min(20, p.change_7d ?? 0)) * 0.008;
  const breadth = 1 + 0.02 * Math.log2(Math.max(1, p.chains.length));
  const age = ageYears(p.listed_at, asOf);
  const ageFactor = age === null ? 0.96 : 0.92 + 0.04 * Math.min(3, Math.max(0, age));
  const size = p.tvl_usd > 50_000_000
    ? Math.pow(50_000_000 / p.tvl_usd, 0.06)
    : 1.04;
  const value = Math.max(1, Math.round(
    p.tvl_usd * multiple * momentum * breadth * ageFactor * size));
  return {
    value, multiple, comps,
    factors: { momentum, breadth, age: ageFactor, size },
  };
}

const FARM_PLAYBOOKS: Record<string, string[]> = {
  'Risk Curators': [
    'Deposit into the curator\'s flagship vault on {chain} and hold through at least one full rebalance cycle — curators reward sticky, not mercenary, capital.',
    'Split across two vaults with different risk bands; allocation breadth is the metric curator points programmes actually read.',
    'Vote or delegate in the underlying lending markets the curator allocates to, and keep the same wallet for every action.',
    'Track the curator\'s weekly allocation reports and move size toward the vaults they are actively growing.',
    'Keep a dated log of deposits, withdrawals and votes — if a retroactive snapshot comes, the wallet history is the claim.',
  ],
  'Onchain Capital Allocator': [
    'Deposit into a managed strategy vault on {chain} and let it run a full epoch without touching it.',
    'Add a second strategy with a different risk profile; allocators measure users by strategies held, not dollars parked.',
    'Use the protocol\'s own routing or automation features at least monthly so the wallet reads as a user, not a farmer.',
    'Join the governance forum under the same identity and comment on allocation proposals with real numbers.',
    'Withdraw only after a snapshot window you have reason to believe in has passed; early exits read as mercenary.',
  ],
  'RWA': [
    'Complete KYC early if the product offers it — RWA distributions gate on verified wallets and queues form fast.',
    'Hold the tokenised asset on {chain} through a full yield cycle and reinvest the first payout instead of claiming it.',
    'Use the asset as collateral or in a lending market where supported; composability usage is the strongest signal.',
    'Keep position size steady across month-ends, when RWA snapshots for reporting are typically taken.',
    'Document source-of-funds paperwork now; a claim you cannot document is a claim you do not have.',
  ],
  'Lending': [
    'Supply a core asset on {chain} and borrow against it at a conservative ratio, then repay in full at least once.',
    'Use both sides of the market over time — supply-only wallets look like yield tourists to points models.',
    'Keep a small position open through a volatility spike; surviving liquidations season is a loyalty signal.',
    'Vote on risk-parameter proposals or delegate to an active delegate and leave the delegation in place.',
    'Avoid looping to inflate volume; lending airdrops increasingly filter recursive leverage.',
  ],
  'Dexs': [
    'Trade weekly on {chain} with varied pairs and sizes; consistent organic flow beats one huge wash day.',
    'Provide liquidity in a mid-tail pool where your share is visible, and leave it through a fee epoch.',
    'Use limit orders, aggregator routes or other native features so the wallet shows product depth.',
    'Hold LP through a rebalancing event instead of fleeing impermanent loss at the first wick.',
    'Keep the same wallet for trading and LP — split wallets halve both signals.',
  ],
  'Yield': [
    'Deposit into the flagship yield vault on {chain} and compound at least twice instead of harvesting.',
    'Try the boosted or locked tranche if one exists; lock duration is usually the points multiplier.',
    'Route a second, smaller position through a different strategy so the account is not a single-vault shell.',
    'Stay through one full points epoch boundary; most programmes snapshot at epoch ends.',
    'Reinvest any partner-token emissions back into the vault rather than selling on receipt.',
  ],
  'Basis Trading': [
    'Deposit into the basis or delta-neutral vault on {chain} and hold through a funding-rate flip.',
    'Size for duration, not spikes: these programmes weight time-in-vault heavily.',
    'Use the native stablecoin or share token in a second protocol to show downstream usage.',
    'Monitor funding and add during negative-funding weeks, when mercenary capital leaves.',
    'Keep withdrawals rare and partial; full exits reset most loyalty counters.',
  ],
  'CDP': [
    'Mint the stablecoin against collateral on {chain} at a safe ratio and keep the position open for a full quarter.',
    'Use the minted stablecoin in a lending or LP market instead of selling it immediately.',
    'Repay a portion and re-mint once, so the wallet shows a full credit lifecycle.',
    'Hold through a peg-stress week without panic-closing; CDP snapshots love survivors.',
    'Participate in stability-fee or collateral-onboarding votes if governance is live.',
  ],
  'Derivatives': [
    'Trade weekly on {chain} with real directional risk; volume with PnL variance reads as a trader, not a bot.',
    'Provide liquidity to the perp or options vault and leave it through a liquidation cascade.',
    'Use advanced order types and keep an open position across a funding settlement.',
    'Avoid self-matching and circular volume — derivatives airdrops run the harshest Sybil filters.',
    'Keep margin topped up during volatility instead of letting the account go dormant.',
  ],
  'Chain': [
    'Bridge a meaningful amount to {chain} through the native bridge and keep it there.',
    'Use three or more native applications: a DEX swap, a lending supply and an NFT or identity mint.',
    'Deploy or interact with a contract monthly so the wallet ages on-chain.',
    'Hold the gas asset and stake or delegate it if the chain supports it.',
    'Vote in chain governance and keep the same wallet from bridge to ballot.',
  ],
  'Payments': [
    'Send real payments through the network on {chain} to distinct counterparties, monthly.',
    'Open and fund a channel or account and keep it active rather than opening and closing for volume.',
    'Receive as well as send; two-way flow is what payments snapshots measure.',
    'Use the official wallet or app at least once so usage is attributable.',
    'Keep amounts human-sized and irregular — round-number loops are filtered first.',
  ],
  'Insurance': [
    'Buy cover on {chain} for a position you actually hold, and renew it once.',
    'Stake in the underwriting pool through a full claims cycle.',
    'Vote on a claim or risk assessment if the protocol allows member votes.',
    'Keep cover active through a market drawdown, when most policies lapse.',
    'Document policy numbers and dates; insurance distributions verify against policy records.',
  ],
  'Restaking': [
    'Restake through the native flow on {chain} and delegate to an operator with a public track record.',
    'Hold through a slashing-conditions update without undelegating.',
    'Use the liquid restaking token in one downstream market to show composability.',
    'Add small top-ups monthly instead of one lump sum, so the wallet shows commitment over time.',
    'Avoid points-marketplace leverage; restaking snapshots increasingly exclude it.',
  ],
};

const DEFAULT_PLAYBOOK = [
  'Use the core product on {chain} with real size and keep the position open through a full epoch.',
  'Touch a second feature of the protocol so the wallet shows depth, not a single deposit.',
  'Join governance or community channels under a consistent identity and contribute something verifiable.',
  'Stay through a volatility week instead of exiting with the mercenary crowd.',
  'Keep one wallet for everything and a dated log of actions for any retroactive claim.',
];

export function farmSteps(p: Protocol): string[] {
  const playbook = FARM_PLAYBOOKS[p.category ?? ''] ?? DEFAULT_PLAYBOOK;
  const chain = p.chains[0] ?? 'its home chain';
  const tvl = p.tvl_usd >= 1e9
    ? `$${(p.tvl_usd / 1e9).toFixed(2)}B`
    : `$${Math.round(p.tvl_usd / 1e6)}M`;
  const steps = playbook.map(step => step.replaceAll('{chain}', chain));
  steps.push(
    `Size the farm against the ${tvl} TVL base: a position that is visible but not dominant, ` +
    `held on ${chain}${p.chains.length > 1 ? ` and mirrored on ${p.chains[1]}` : ''}, ` +
    'is the profile retroactive distributions reward.');
  return steps.slice(0, 6);
}

export function thesisFor(p: Protocol, row: { multiple: number; comps: number }): string {
  const tvl = p.tvl_usd >= 1e9
    ? `$${(p.tvl_usd / 1e9).toFixed(2)}B`
    : `$${Math.round(p.tvl_usd / 1e6)}M`;
  const cat = p.category ?? 'Uncategorised';
  const compText = row.comps > 0
    ? `${cat} neighbours trade at a shrunk median ${row.multiple.toFixed(2)}× TVL (${row.comps} comps)`
    : `${cat} has no priced neighbours yet, so the global ${row.multiple.toFixed(2)}× TVL multiple applies`;
  const momentum = p.change_7d === null
    ? 'momentum unreported'
    : `7-day TVL ${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%`;
  return `${tvl} TVL across ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}; ` +
    `${compText}; ${momentum}. Records no token in the snapshot — ` +
    'the implied value is what that record would price at if a token issued today.';
}

export function buildBoard(snapshot: Snapshot): {
  rows: BoardRow[];
  globalMultiple: number;
  categories: CategoryMultiple[];
} {
  const multiples = categoryMultiples(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const eligible = snapshot.protocols.filter(boardEligible);
  // Every watchlist slug must appear, even if a future snapshot's rule
  // and this eligibility filter ever disagree.
  const bySlug = new Map(snapshot.protocols.map(p => [p.slug, p]));
  for (const slug of snapshot.watchlist) {
    if (!eligible.some(p => p.slug === slug) && bySlug.has(slug)) {
      eligible.push(bySlug.get(slug)!);
    }
  }
  const rows = eligible.map(p => {
    const priced = impliedValue(p, multiples, snapshot.as_of);
    return {
      slug: p.slug,
      name: p.name,
      rank: 0,
      implied_value_usd: priced.value,
      farm_steps: farmSteps(p),
      category: p.category ?? 'Uncategorised',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      watchlist: watchlist.has(p.slug),
      multiple: priced.multiple,
      comp_count: priced.comps,
      confidence: (priced.comps >= 6 ? 'high' : priced.comps >= 2 ? 'medium' : 'low') as BoardRow['confidence'],
      factors: priced.factors,
      thesis: thesisFor(p, priced),
    };
  });
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
  rows.forEach((row, i) => { row.rank = i + 1; });
  return {
    rows,
    globalMultiple: multiples.global,
    categories: [...multiples.byCategory.values()]
      .sort((a, b) => b.comps - a.comps),
  };
}

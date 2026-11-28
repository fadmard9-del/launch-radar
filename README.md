[![make.fun bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/fadmard9-del/launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/fadmard9-del/launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# LaunchRadar

**178 pre-token protocols ranked by implied value — each with a value range, a confidence label, a launch score and a farm plan — derived entirely from one sealed DefiLlama snapshot.**

An entry for make.fun's [“Build the best token launch radar”](https://make.fun/bounty/token-radar-01) bounty. The program reads the snapshot, prices every protocol that holds TVL but has no token yet the way the market prices its token-bearing category peers, and writes a dashboard a farmer can act on.

## What it does

- **Covers the whole watchlist and goes past it.** All 40 watchlist protocols (TVL ≥ $50M, no token) plus 138 early finds below the floor, ranked by implied value — the floor is where the radar starts, not where it stops.
- **Ranges, not points.** Each category's peer multiple is a distribution (the market cap ÷ TVL of its token-bearing protocols, winsorised). Every row carries the value at the peer P25, P50 and P75; the board ranks on P50 and prints the range beside it.
- **Confidence, shown.** Thin peer sets are shrunk toward the global median (0.21×) and labelled low confidence — a category with one token peer never gets to pretend precision.
- **A separate launch score (0–100).** Value if it launches is one question; whether it launches is another. The score uses only what the snapshot records: TVL scale, how tokenised the category already is, age, momentum and multi-chain reach.
- **An honesty check, in the open.** The same formula run over the 128 protocols that already have tokens lands at a median of 0.92× of their real market caps, with the middle half between 0.26× and 2.98×. An order-of-magnitude compass, not a price list — the method page says so, next to the survivorship-bias warning.
- **Farm plans from each protocol's own record.** A thesis from its signals, the counted action for its category family (curator vaults, lending loops, DEX liquidity, RWA holds, chain residency…), sized capital, a hold window from its age, the risk specific to its category, and exit triggers.
- **A dashboard that answers “what do I farm first?”** Filter by category or chain, sort by implied value, by launch score, or by value × launch score; open any protocol for its valuation waterfall and farm plan; drag the assumption sliders to re-price the whole board under your own multiples.

## Run it

```
node main.ts --input <snapshot.json|directory>   # writes /output (or $MAKEFUN_OUTPUT_DIR)
```

Node 22, standard library only. It writes `board.json` (the ranked board), `data.js` beside the copied `dashboard/` (a static page, no network), the `screenshots/`, and `dossier.json`.

## Reading the numbers

`implied = TVL × peer multiple × momentum × maturity × reach`, with momentum deliberately weak (7-day TVL is noisy) and maturity capped at three years. Implied values use circulating market cap, not FDV, and are comparisons, not predictions: a protocol that never launches makes its row worth zero, and no farm plan here is financial advice.

## Layout

- `main.ts` — the program: snapshot in, board + dashboard + dossier out
- `lib/model.ts` — the peer-multiple model, the launch score, the farm playbooks
- `dashboard/` — the static dashboard (board, detail, live set, method)
- `screenshots/` — the board, a protocol detail, a filtered view
- `vendor/makefun-board.ts` — the kit's dossier library, byte-identical

## License

MIT — see `LICENSE`.

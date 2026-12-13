# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Gading123-alt/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Gading123-alt/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**TOKEN LAUNCH RADAR — what would the token be worth if it issued today?**

198 tokenless protocols priced against their priced neighbours: every
protocol that records a token with a market cap gives a neighbour
ratio (mcap ÷ TVL); each category's multiple is its median ratio,
winsorised and shrunk toward the global median by comp count, then
adjusted for 7-day momentum, chain breadth, listing age and size.
Steakhouse Financial tops the board at $613M implied; Sentora Curator,
Gauntlet, USDD and Veda follow — and 158 off-watchlist finds below or
beside the $50M floor are ranked with the same rigour, because the
floor is a watchlist, never a ceiling.

Every row carries its multiple, comp count, confidence, the four
adjustment factors and a six-step farm plan sized against its own TVL
base and chains. The dashboard adds search, category/confidence/
watchlist filters, a TVL-vs-implied scatter, the category-multiple
audit and the full methodology — the model shows its work.

A protocol *records* no token in the sealed snapshot; that is not
proof it has none, and implied value is this board's claim, never a
prediction that a token will issue.

## Run it

```sh
MAKEFUN_BOT_DIR=$PWD MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=out node main.ts
python3 -m http.server 8080 --directory out
# open http://localhost:8080/dashboard/
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

# Ai-Trader

**[Paper trade BTC/USD](https://animesh-shukla.dampchicory512.chatgpt.site/risk/)** · [Standalone demo](demo.html) · [Portfolio](https://animesh-shukla.dampchicory512.chatgpt.site/)

### Resume a paper position across devices

Save a paper session and restore it on another device. The server rebuilds equity from simulated fills in chronological order. Each buy reconstructs gross cash, fees and price impact before checking the cap. The next order waits for a fresh quote in the original mode. The replay checks arithmetic and limits. It cannot authenticate a historical quote or prove a real fill. No brokerage connections are involved.

Open [Saved work](https://animesh-shukla.dampchicory512.chatgpt.site/risk/#saved) on the hosted demo. Sign in with ChatGPT before starting. The public demo stays available to guests. Each signed-in visitor has one optional copy for this project. A stale edit from another tab cannot overwrite a newer save. You can download or delete your copy.

The hosted application uses a [project-specific validator](examples/checkpoint.mjs) and stores account-scoped data in D1. The local workbench runs without access to hosted identities or user records. To check a downloaded file offline, run the following commands from this repository. They check consistency, not authorship.

```sh
node --test examples/checkpoint.test.mjs
node examples/check-save.mjs risk-save.json
```

### How much can the second order cost?

In the [paper desk](https://animesh-shukla.dampchicory512.chatgpt.site/risk/), choose displayed depth and an average price impact limit before the first buy. A fill consumes price levels in the current snapshot. The next buy measures its average against the original best ask, even when that level is depleted. The comparison uses the full simulated notional before display rounding. A limit restricts entries only.

The desk pauses if the selected source is unavailable. Single-quote mode is an explicit simulation without a depth check. The first fill locks the mode and limit until reset. A fresh snapshot replaces the old book. No order is sent to an exchange. Run `node --test examples/depth.test.mjs`.

## Would the order fill at the displayed price?

Try a paper order on the [BTC/USD desk](https://animesh-shukla.dampchicory512.chatgpt.site/risk/). It walks through up to 100 bid or ask levels from a [Coinbase Exchange Level 2 snapshot](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-book). A displayed size is already aggregated at its price. Using the order count as a multiplier would create liquidity that was never offered.

The simulator tracks quantities in satoshis and prices in cents. It accumulates gross value before rounding and applies one simulated fee per side. It rejects partial execution if the available levels run out. Reusing the same snapshot deducts earlier simulated fills. Export the journal to check every price and amount. With no depth feed, a single-price estimate is labelled separately. This simulation cannot predict network latency, order priority, cancellations or price changes between snapshots.

Run `node examples/market.mjs 100 --depth` for the public order book. Run `node --test examples/depth.test.mjs` offline. The deterministic example buys 0.10 BTC at $100 and 0.10 BTC at $101 for a weighted price of $100.50 before fees, 50 basis points above the best ask.

## What changes if I buy more?

Set an order size and a percentage move in the [paper desk](https://animesh-shukla.dampchicory512.chatgpt.site/risk/). Compare keeping the current position against adding the proposed buy. Both paths close at the same hypothetical bid. Each figure includes the spread and the simulated fees that apply to that path.

The middle row shows the cost of buying and immediately closing at the current bid. The outer rows apply the same percentage move in opposite directions. These are conditional outcomes with assumed fills, not forecasts. Running the comparison leaves the cash balance and trade journal alone.

Run `node examples/market.mjs 100` for a five-percent scenario on the public quote. The [offline tests](examples/shock.test.mjs) independently close both paper positions at each exit price and check the resulting cash.

## Inspect risk as it happened

Open the [paper desk](https://animesh-shukla.dampchicory512.chatgpt.site/risk/) and move the hour slider. Return, current drawdown, maximum drawdown and recovery are recalculated through the selected close. A later recovery can never change the snapshot for an earlier hour.

Run `node examples/history.mjs` for an hourly table in basis points. The [path calculation](examples/drawdown.mjs) uses the first opening price followed by 24 consecutive completed Coinbase hourly closes. This avoids assuming that an intrahour high came before a low. It can understate intrahour drawdowns. The numbers describe the price path, excluding fees and positions. No account or order access is used.

Run the offline checks with `node --test examples/*.test.mjs`.

## Run a paper fill at the current ask

The [paper account](examples/market.mjs) reads the public Coinbase Exchange BTC/USD ticker. It starts with $10,000, buys at the ask and marks the position at the bid after a simulated 0.10% fee on each side. Quotes older than 30 seconds, crossed prices and spreads above 1% block fills. Each entry records price, size, fee and quote time. No exchange credentials, wallet or order endpoint are involved. The default command uses a single displayed quote. Add `--depth` to use the aggregate book.

Run with Node.js 20 or later from the repository root.

```sh
node examples/market.mjs 100
```

Run the deterministic checks with `node examples/market.test.mjs`. Run `node examples/history.mjs` to review the last 24 complete UTC hours from [Coinbase Exchange](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles). The chart rejects incomplete hourly series. A historical close can never be used as a live bid or ask.

The preview simulates a buy and immediate exit without touching the book. Its cost is the difference between net liquidation values before and after that buy, including bid/ask spread and rounded fees. A session keeps the 500th entry available for an exit. The example does not submit trades or calculate investment recommendations.

The argument is the simulated buy size in whole US dollars. The JSON uses cents and satoshis. Each command starts a new session.

## Run the interactive case study

Screen up to 50 independent paper entries at the same realized loss. The server replays the 28 cases exported from the Python risk engine and rejects unsupported sizes. Totals do not account for sequential fills or changes in portfolio equity. The simulation cannot send orders.

From the repository root with Node.js 20 or later, run

```sh
node workbench/server.mjs
```

Open [localhost:8080](http://127.0.0.1:8080). The UI and API share the same origin.

## Project notes

Choose a simulated entry order and check the risk engine’s decision. The [28 saved examples](risk-examples.json) use a synthetic unit price of $1. With $100,000 of equity, compare $2,999 and $3,000 of realized loss to see the daily stop take precedence over order sizing. Run `python scripts/risk_examples.py` from the repository root after installing the package to regenerate the examples. No exchange connection is used.

Paper-first quantitative risk, regime-detection, and crypto execution service written in Python. Orders proposed by strategies or LLM workflows pass through deterministic sizing clamps, circuit breakers, and a file-backed kill switch before reaching any venue adapter.

> **Default Safety Posture:** Runs in `paper` mode with simulated capital against public/testnet market data. A persistent `data/STOP` sentinel file halts all entry orders across process restarts.

## Architecture

| Layer | Module | Responsibility |
| :--- | :--- | :--- |
| **Deterministic Risk** | `src/godmode/risk/engine.py` | Position sizing clamps (`APPROVE` / `CLAMP` / `REJECT`), max drawdown halt, daily loss stop, consecutive-loss guard; risk-reducing exits bypass entry gates |
| **Tail Risk (VaR/FHS)** | `src/godmode/risk/var_models.py` | Pure-NumPy Cornish-Fisher Modified VaR with Jaschke-Chernozhukov monotonicity domain guard and Filtered Historical Simulation fallback |
| **Microstructure Policy** | `src/godmode/risk/policy_veto.py` | Welford online Order Flow Imbalance (OFI) z-score gate with a $\sigma_{\min} = 0.05$ quiet-market floor, spread cap, and inventory pressure check |
| **Regime Detection** | `src/godmode/strategies/cusum_regime.py` | Symmetric two-sided $O(1)$ Page-CUSUM filter over EWMA-standardized log returns (`BULL_BREAK` / `BEAR_BREAK`) |
| **Microstructure Scorer** | `src/godmode/agents/laya_engine.py`, `jev_trader_engine.py` | 12-feature microstructure extractor with vectorized NumPy linear/softmax scoring heads and optional ONNX model loading (`LAYA_MODEL_PATH`) |
| **Decision & Calibration** | `src/godmode/agents/brain.py`, `core/singularity_loop.py` | Optional multi-agent analyst/debate pipeline (`LiteLLM`), SQLite audit log, and Brier/Sharpe walk-forward parameter evaluation |
| **Backtesting** | `src/godmode/backtest/runner.py` | Deterministic CSV OHLCV EMA-crossover replay with explicit fee drag (`Decimal` arithmetic, SQLite run tracking) |
| **Execution Adapters** | `src/godmode/execution/` | CCXT sandbox/testnet connectivity (`Binance` / `Bybit`), post-only pegging helpers, Indian broker adapter scaffolding, and async live/paper loop |
| **Telemetry UI** | `src/godmode/dashboard/app.py`, `dashboard/streamlit_app.py` | FastAPI + WebSocket server (`/api/status`, `/api/stop`, `/api/resume`, `/api/backtest/run`, `/api/monte_carlo`) and optional Streamlit view |

## Deterministic Risk Controls

| Guard | Default Condition | Action |
| :--- | :--- | :--- |
| **Kill Switch** | `data/STOP` file present | Blocks entry orders across restarts (`POST /api/stop` / `godmode stop`) |
| **Max Drawdown** | Equity drops $\ge 15.0\%$ from peak | `REJECT` + triggers desk halt |
| **Daily Loss Stop** | Realized daily loss $\ge 3.0\%$ of equity | `REJECT` for new entries |
| **Exposure / Position Caps** | Order exceeds $10\%$ equity per symbol or $60\%$ gross exposure | `CLAMP` down to permitted notional, or `REJECT` if zero headroom |
| **Welford OFI Veto** | Standardized order-flow z-score $> 2.5\sigma$ ($\sigma_{\min} = 0.05$) | `VETO` adverse-selection entry |

## Quickstart

```powershell
git clone https://github.com/Animesh8979/Ai-Trader.git
cd Ai-Trader
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev,dashboard]"
```

Configure optional API keys if testing live testnet feeds or LLM workflows:

```powershell
copy .env.example .env
```

Run the unit and integration test suite:

```powershell
$env:PYTHONIOENCODING="utf-8"
pytest tests/ -v
```

Start the FastAPI telemetry dashboard:

```powershell
uvicorn godmode.dashboard.app:app --host 127.0.0.1 --port 8000
```

## Limitations & Scope

- **Paper-First Validation:** Venue connectivity targets exchange sandboxes/testnets and simulated paper execution; live capital deployment requires explicit configuration and is not active by default.
- **Offline Microstructure Fallback:** `LayaEngine` uses lightweight deterministic 12-feature NumPy scoring weights unless an external `.onnx` artifact is explicitly supplied via `LAYA_MODEL_PATH`.

## License

MIT. Intended for quantitative research, backtesting, and educational use; not financial advice.

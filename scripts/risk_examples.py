"""Generate deterministic risk decisions without a feed, wallet or exchange."""
import json
from pathlib import Path
from godmode.core.config import RiskLimits
from godmode.risk import OrderProposal, RiskEngine, PortfolioState

def examples():
    limits = RiskLimits(max_position_pct=10, max_total_exposure_pct=60,
                        max_daily_loss_pct=3, max_drawdown_pct=15,
                        max_consecutive_losses=6, per_order_max_notional=5000,
                        min_order_notional=10, max_open_positions=8)
    engine = RiskEngine(limits)
    for loss in (0, 2999, 3000, 4000):
        for amount in (5, 10, 2500, 5000, 5001, 10000, 15000):
            proposal = OrderProposal("BTC/USDT", "buy", qty=str(amount), price="1")
            state = PortfolioState(equity="100000", day_realized_pnl=str(-loss))
            result = engine.evaluate(proposal, state)
            yield dict(amount=amount, loss=loss, verdict=result.verdict.value,
                       approved=float(result.approved_qty), reasons=result.reasons)

if __name__ == "__main__":
    rows = list(examples())
    assert len(rows) == 28
    for r in rows:
        expected = 0 if r["loss"] >= 3000 or r["amount"] < 10 else min(r["amount"], 5000)
        assert r["approved"] == expected, r
    Path("risk-examples.json").write_text(json.dumps(rows, indent=2), encoding="utf8")
    print("Checked 28 simulated order decisions")

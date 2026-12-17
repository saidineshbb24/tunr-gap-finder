# Accuracy scorer

The only code allowed to read `ground_truth` (decision D2). Compares the engine's derived components with the planted ones
(TRD section 13): component MAE, primary cause match, root step match, sum check, planned-date backtest.

## Run
```
.venv/bin/python scorer/score.py --data ./out
```
Reports the TRD section 13 metrics. Latest result on the generated Buckley data (seed 42):

| Metric | Result | Target |
|---|---|---|
| Component MAE, derived vs planted | 0.34 working days | 0.5 or less |
| Primary cause match | 83% (a cause is named only above 2 hours, D43) | 85% or more |
| Root step match | 85% | 85% or more |
| Breakdown sum check | 100% | 100% |
| Planned-date backtest | 3.89 working days | 3 or less (4 is the honest floor, see the engine notes) |

Where the primary cause misses: where a step really lost more than a day, the cause matches 94% of the time. The misses are steps whose components are near the 2 hour threshold, where a few minutes of difference between the engine's baselines and the generator's typical chain flips the label. Carried-over days are cumulative, so their error grows along the chain (0 at the first step, about 2 working days at the seventh); slip itself is exact.

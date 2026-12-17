"""Derivation engine (decision D15): derive(sources, overrides, as_of) -> TurnModel.
Planned modules: sources.py (reader seam), step_map.py, baselines.py, breakdown.py, predict.py, rollup.py.
Must never read ground_truth. Pure: no clock reads, no HTTP."""

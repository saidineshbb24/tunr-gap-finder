from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    api_prefix: str = "/api/v1"
    data_dir: Path = ROOT / "out"  # generator output, never committed
    data_date: str = "2026-12-16T17:00:00"  # D19: the end of the generated data, in each property's local time, shown on every screen
    step_map_file: Path = ROOT / "backend" / "config" / "step_map.json"
    overrides_file: Path = ROOT / "backend" / "data" / "overrides.json"
    rents_file: Path = ROOT / "backend" / "data" / "rents.json"  # D47: rent per property, unit type and unit; gitignored
    cors_origins: str = "http://localhost:5173"
    anthropic_api_key: str = ""  # lives in .env only


@lru_cache
def get_settings() -> Settings:
    return Settings()

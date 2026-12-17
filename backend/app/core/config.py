from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    api_prefix: str = "/api/v1"
    data_dir: Path = ROOT / "out"  # generator output, never committed
    overrides_file: Path = ROOT / "backend" / "data" / "overrides.json"
    cors_origins: str = "http://localhost:5173"
    anthropic_api_key: str = ""  # lives in .env only


@lru_cache
def get_settings() -> Settings:
    return Settings()

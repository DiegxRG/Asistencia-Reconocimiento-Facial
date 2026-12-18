from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import SecretStr

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")
    database_url: str = "postgresql+psycopg://trener:change-me@127.0.0.1:55432/trener_dev"
    app_env: str = "development"
    allow_simulator: bool = True
    unifi_webhook_token: SecretStr | None = None
    unifi_webhook_trusted_ip: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()

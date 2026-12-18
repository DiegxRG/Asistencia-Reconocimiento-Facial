"""Configuración privada del conector. Nunca devolver la clave a la API del navegador."""
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, SecretStr, ValidationError

CONFIG_PATH = Path(__file__).resolve().parents[4] / ".local" / "unifi-monitor.json"


class MonitorConfig(BaseModel):
    model_config = ConfigDict(extra="ignore")
    console_url: str
    api_key: SecretStr
    verify_tls: bool = True

    @property
    def fingerprint(self) -> str:
        return hashlib.sha256((self.console_url + str(self.verify_tls) + self.api_key.get_secret_value()).encode()).hexdigest()


def load_monitor_config() -> tuple[MonitorConfig | None, str | None]:
    try:
        if not CONFIG_PATH.exists():
            return None, "not_configured"
        config = MonitorConfig.model_validate(json.loads(CONFIG_PATH.read_text(encoding="utf-8-sig")))
        url = urlsplit(config.console_url)
        if (len(config.console_url) > 512 or url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment
                or url.path not in ("", "/") or url.netloc.endswith(":") or url.port == 0):
            return None, "invalid_configuration"
        key = config.api_key.get_secret_value()
        if not 1 <= len(key) <= 4096 or any(not 33 <= ord(char) <= 126 for char in key):
            return None, "invalid_configuration"
        config.console_url = config.console_url.rstrip("/")
        return config, None
    except (OSError, ValueError, ValidationError):
        return None, "invalid_configuration"

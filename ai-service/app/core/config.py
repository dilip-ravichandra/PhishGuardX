from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        protected_namespaces=('settings_',),  # suppress model_ namespace warning
    )

    host: str = "0.0.0.0"
    port: int = 8000
    log_level: str = "info"
    environment: str = "development"
    model_path: Path | None = None
    sklearn_model_path: Path = Path("model_artifacts/phishguard_sklearn.joblib")
    training_report_path: Path = Path("model_artifacts/training_report.json")
    device: str = "cpu"
    max_batch_size: int = 32


settings = Settings()

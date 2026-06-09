from pydantic_settings import BaseSettings, SettingsConfigDict


def _split_csv(value: str) -> list[str]:
    return [item.strip().rstrip("/") for item in value.split(",") if item.strip()]


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    OSRM_BASE_URL: str = "https://router.project-osrm.org"
    DATABASE_URL: str = "sqlite:///./ievrs.db"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    CORS_ORIGIN_REGEX: str | None = None

    # Default city center: Jammu
    DEFAULT_LAT: float = 32.7266
    DEFAULT_LON: float = 74.8691

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() in {"production", "prod"}

    @property
    def cors_origin_list(self) -> list[str]:
        origins = _split_csv(self.CORS_ORIGINS)
        if self.is_production and "*" in origins:
            raise ValueError("CORS_ORIGINS cannot include '*' in production")
        return origins

    @property
    def cors_origin_regex(self) -> str | None:
        if not self.CORS_ORIGIN_REGEX:
            return None
        return self.CORS_ORIGIN_REGEX.strip() or None


settings = Settings()

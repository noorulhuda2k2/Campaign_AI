from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CampaignType = Literal["single_product", "multi_product"]
CampaignStatus = Literal[
    "draft", "ready", "queued", "generating", "completed",
    "partially_completed", "failed", "archived",
]
JobStatus = Literal["pending", "queued", "processing", "completed", "partially_completed", "failed", "cancelled"]
POSTER_PRESETS = {
    "instagram_square": (1080, 1080),
    "instagram_portrait": (1080, 1350),
    "instagram_story_reel": (1080, 1920),
    "facebook_post": (1200, 630),
    "facebook_portrait": (1080, 1350),
    "facebook_cover": (1640, 624),
    "promotional_poster": (1080, 1350),
    "product_advertisement": (1200, 1200),
    "website_banner": (1920, 600),
    "landscape_advertisement": (1920, 1080),
}
CUSTOM_POSTER_PRESET = "custom"
POSTER_DIMENSION_MIN = 100
POSTER_DIMENSION_MAX = 4000


def validate_poster_settings(value: dict[str, Any]) -> dict[str, Any]:
    settings = dict(value)
    preset = settings.get("poster_preset")
    if preset is None:
        return settings
    if not isinstance(preset, str):
        raise ValueError("Poster dimension preset must be a string")  # noqa: TRY004
    if preset == CUSTOM_POSTER_PRESET:
        width = settings.get("poster_width")
        height = settings.get("poster_height")
        if type(width) is not int or type(height) is not int:
            raise ValueError("Custom poster width and height must be integers")
        if not POSTER_DIMENSION_MIN <= width <= POSTER_DIMENSION_MAX:
            raise ValueError(f"Custom poster width must be from {POSTER_DIMENSION_MIN} to {POSTER_DIMENSION_MAX} pixels")
        if not POSTER_DIMENSION_MIN <= height <= POSTER_DIMENSION_MAX:
            raise ValueError(f"Custom poster height must be from {POSTER_DIMENSION_MIN} to {POSTER_DIMENSION_MAX} pixels")
        return settings

    dimensions = POSTER_PRESETS.get(preset)
    if dimensions is None:
        raise ValueError("Unknown poster dimension preset")
    for key, expected in zip(("poster_width", "poster_height"), dimensions):
        provided = settings.get(key, expected)
        if type(provided) is not int or provided != expected:
            raise ValueError(f"{key.replace('_', ' ').capitalize()} does not match the selected poster preset")
        settings[key] = expected
    return settings


class CampaignCreate(BaseModel):
    company_id: int = Field(gt=0)
    campaign_name: str = Field(min_length=1, max_length=180)
    description: str | None = Field(default=None, max_length=5000)
    campaign_type: CampaignType
    campaign_objective: str | None = Field(default=None, max_length=100)
    campaign_theme: str | None = Field(default=None, max_length=200)
    campaign_status: CampaignStatus = "draft"
    product_ids: list[int] = Field(default_factory=list, max_length=100)
    start_date: date | None = None
    end_date: date | None = None
    target_audience: dict[str, Any] = Field(default_factory=dict)
    advertising_platforms: list[str] = Field(default_factory=list, max_length=20)
    creative_settings: dict[str, Any] = Field(default_factory=dict)
    strategy_settings: dict[str, Any] = Field(default_factory=dict)
    budget: float | None = Field(default=None, ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    daily_budget: float | None = Field(default=None, ge=0)
    duration_days: int | None = Field(default=None, ge=1, le=3650)
    priority: Literal["low", "normal", "high", "urgent"] = "normal"

    @field_validator("campaign_name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Campaign name is required")
        return value

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("creative_settings")
    @classmethod
    def poster_dimensions_valid(cls, value: dict[str, Any]) -> dict[str, Any]:
        return validate_poster_settings(value)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("End date must be on or after the start date")
        return self


class CampaignUpdate(BaseModel):
    campaign_name: str | None = Field(default=None, min_length=1, max_length=180)
    description: str | None = Field(default=None, max_length=5000)
    campaign_type: CampaignType | None = None
    campaign_objective: str | None = Field(default=None, max_length=100)
    campaign_theme: str | None = Field(default=None, max_length=200)
    campaign_status: CampaignStatus | None = None
    product_ids: list[int] | None = Field(default=None, max_length=100)
    start_date: date | None = None
    end_date: date | None = None
    target_audience: dict[str, Any] | None = None
    advertising_platforms: list[str] | None = Field(default=None, max_length=20)
    creative_settings: dict[str, Any] | None = None
    strategy_settings: dict[str, Any] | None = None
    budget: float | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=10)
    daily_budget: float | None = Field(default=None, ge=0)
    duration_days: int | None = Field(default=None, ge=1, le=3650)
    priority: Literal["low", "normal", "high", "urgent"] | None = None

    @field_validator("campaign_name")
    @classmethod
    def normalize_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Campaign name cannot be empty")
        return value

    @field_validator("creative_settings")
    @classmethod
    def poster_dimensions_valid(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        return validate_poster_settings(value) if value is not None else None


class CampaignProductInput(BaseModel):
    product_id: int = Field(gt=0)
    display_order: int = Field(default=0, ge=0)
    is_featured: bool = False
    product_role: str | None = Field(default=None, max_length=100)


class CampaignProductsInput(BaseModel):
    products: list[CampaignProductInput] = Field(min_length=1, max_length=100)


class CampaignProductResponse(BaseModel):
    id: int
    product_id: int | None
    display_order: int
    is_featured: bool
    product_role: str | None
    product_snapshot: dict[str, Any]


class CampaignResponse(BaseModel):
    id: int
    company_id: int | None
    created_by: int
    company_snapshot: dict[str, Any]
    campaign_name: str
    campaign_slug: str
    description: str | None
    campaign_type: CampaignType
    campaign_objective: str | None
    campaign_theme: str | None
    campaign_status: CampaignStatus
    start_date: date | None
    end_date: date | None
    target_audience: dict[str, Any]
    advertising_platforms: list[str]
    creative_settings: dict[str, Any]
    strategy_settings: dict[str, Any]
    budget: float | None
    currency: str
    daily_budget: float | None
    duration_days: int | None
    priority: str
    version_number: int
    generated_asset_count: int
    products: list[CampaignProductResponse]
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None


class CampaignAssetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    campaign_id: int
    generation_job_id: int | None
    asset_type: str
    asset_name: str
    file_name: str
    mime_type: str | None
    file_size: int
    width: int | None
    height: int | None
    aspect_ratio: str | None
    platform: str | None
    prompt_used: str | None
    model_name: str | None
    generation_status: str
    version_number: int
    created_at: datetime
    download_url: str = ""


class CampaignJobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    campaign_id: int
    generation_type: str
    provider: str | None
    model_name: str | None
    job_status: JobStatus
    progress_percentage: int
    request_payload: dict[str, Any]
    response_metadata: dict[str, Any]
    error_message: str | None
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    generated_asset_count: int = 0


class CampaignHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    campaign_id: int
    user_id: int
    action_type: str
    action_description: str
    previous_data: dict[str, Any]
    updated_data: dict[str, Any]
    version_number: int
    created_at: datetime


class CampaignVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    campaign_id: int
    version_number: int
    campaign_snapshot: dict[str, Any]
    change_summary: str
    created_by: int
    created_at: datetime


class CampaignDownloadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    campaign_id: int
    version_id: int | None
    download_name: str
    export_format: str
    file_size: int
    download_status: str
    created_by: int
    created_at: datetime
    file_url: str = ""

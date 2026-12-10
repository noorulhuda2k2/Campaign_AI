from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, field_validator


class CompanyPayload(BaseModel):
    company_name: str = Field(min_length=1, max_length=150)
    brand_name: str | None = Field(default=None, max_length=150)
    website: HttpUrl | None = None
    business_email: EmailStr | None = None
    business_phone: str | None = Field(default=None, max_length=50)
    year_established: int | None = Field(default=None, ge=1800, le=datetime.now().year)
    short_description: str | None = Field(default=None, max_length=300)
    biography: str | None = Field(default=None, max_length=2000)
    mission: str | None = Field(default=None, max_length=1000)
    vision: str | None = Field(default=None, max_length=1000)
    unique_selling_proposition: str | None = Field(default=None, max_length=1000)
    core_values: list[str] = Field(default_factory=list)
    primary_industry: str | None = None
    secondary_industries: list[str] = Field(default_factory=list)
    business_niche: str | None = Field(default=None, max_length=150)
    business_type: str | None = None
    business_model: str | None = None
    country: str | None = None
    state: str | None = None
    city: str | None = None
    area: str | None = None
    address: str | None = Field(default=None, max_length=500)
    postal_code: str | None = Field(default=None, max_length=30)
    is_online_business: bool = False
    operating_regions: list[str] = Field(default_factory=list)
    target_customer_type: str | None = None
    target_age_groups: list[str] = Field(default_factory=list)
    target_gender: str | None = None
    target_locations: list[str] = Field(default_factory=list)
    customer_interests: list[str] = Field(default_factory=list)
    audience_description: str | None = Field(default=None, max_length=1000)
    brand_colors: dict[str, str] = Field(default_factory=dict)
    brand_font: str | None = None
    brand_personality: list[str] = Field(default_factory=list)
    brand_tone: list[str] = Field(default_factory=list)

    @field_validator("company_name")
    @classmethod
    def company_name_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Company name is required")
        return value


class CompanyResponse(CompanyPayload):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    company_logo: str | None = None
    brand_guidelines: str | None = None
    created_at: datetime
    updated_at: datetime


class ProductPayload(BaseModel):
    product_name: str = Field(min_length=1, max_length=150)
    slug: str | None = Field(default=None, max_length=180)
    sku: str | None = Field(default=None, max_length=100)
    category: str | None = Field(default=None, max_length=100)
    subcategory: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    short_description: str | None = Field(default=None, max_length=500)
    product_type: str | None = None
    target_market: str | None = Field(default=None, max_length=50)
    product_positioning: str | None = Field(default=None, max_length=50)
    brand_name: str | None = Field(default=None, max_length=150)
    price: float | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, max_length=10)
    discounted_price: float | None = Field(default=None, ge=0)
    cost_price: float | None = Field(default=None, ge=0)
    price_type: str | None = None
    stock_quantity: int = Field(default=0, ge=0)
    stock_status: Literal["In Stock", "Low Stock", "Out of Stock", "Made to Order", "Preorder"] = "In Stock"
    product_status: Literal["Active", "Draft", "Archived"] = "Active"
    min_order_quantity: int = Field(default=1, ge=1)
    max_order_quantity: int | None = Field(default=None, ge=1)
    features: list[str] = Field(default_factory=list)
    benefits: list[str] = Field(default_factory=list)
    selling_points: list[str] = Field(default_factory=list)
    variants: list[Any] = Field(default_factory=list)
    specifications: dict[str, Any] = Field(default_factory=dict)
    marketing_information: dict[str, Any] = Field(default_factory=dict)
    usage_information: dict[str, Any] = Field(default_factory=dict)
    skincare_information: dict[str, Any] = Field(default_factory=dict)
    seo_information: dict[str, Any] = Field(default_factory=dict)
    availability_status: str | None = None
    purchase_url: HttpUrl | None = None

    @field_validator("product_name")
    @classmethod
    def product_name_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Product name is required")
        return value

    @field_validator("slug", "sku", "category", "subcategory", "target_market", "product_positioning", "brand_name", "short_description")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

class ProductImageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    image_path: str
    image_type: str = "gallery"
    is_primary: bool
    display_order: int


class ProductResponse(ProductPayload):
    model_config = ConfigDict(from_attributes=True)
    id: int
    company_id: int
    main_image: str | None = None
    created_at: datetime
    updated_at: datetime
    images: list[ProductImageResponse] = Field(default_factory=list)


class BrandAssetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    asset_name: str
    asset_type: str
    file_path: str
    created_at: datetime

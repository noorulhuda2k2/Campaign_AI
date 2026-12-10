import json
import logging
import mimetypes
import re
import textwrap
import uuid
import zipfile
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from decimal import Decimal
from io import BytesIO
from pathlib import Path, PurePosixPath
from typing import Any, Protocol

from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from .campaign_schemas import POSTER_DIMENSION_MAX, POSTER_DIMENSION_MIN
from .core.config import CAMPAIGN_ASSET_DIR, CAMPAIGN_DOWNLOAD_DIR, UPLOADS_ROOT
from .database import SessionLocal
from .models import (
    Campaign,
    CampaignAsset,
    CampaignGenerationJob,
    CampaignHistory,
    CampaignProduct,
    CampaignVersion,
    Company,
    Product,
)
from .product_service import build_campaign_product_context

logger = logging.getLogger(__name__)
CAMPAIGN_ASSET_DIR.mkdir(parents=True, exist_ok=True)
CAMPAIGN_DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)

IMAGE_FORMATS = {
    "JPEG": (".jpg", "image/jpeg"),
    "PNG": (".png", "image/png"),
    "WEBP": (".webp", "image/webp"),
}
IMAGE_SUFFIXES = {".bmp", ".gif", ".jpeg", ".jpg", ".png", ".tif", ".tiff", ".webp"}


@dataclass
class GeneratedAsset:
    asset_type: str
    asset_name: str
    file_name: str
    content: bytes
    mime_type: str | None = None
    platform: str | None = None
    prompt_used: str | None = None
    width: int | None = None
    height: int | None = None


@dataclass
class GenerationResult:
    provider: str
    model_name: str | None = None
    assets: list[GeneratedAsset] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)


class CampaignGenerationProvider(Protocol):
    def generate(self, context: dict[str, Any]) -> GenerationResult: ...


def slugify_campaign(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "campaign"


def company_snapshot(company: Company | None, fallback: dict[str, Any] | None = None) -> dict[str, Any]:
    if company is None:
        return dict(fallback or {})
    return {
        "id": company.id,
        "company_name": company.company_name,
        "brand_name": company.brand_name,
        "company_logo": company.company_logo,
        "primary_industry": company.primary_industry,
        "business_niche": company.business_niche,
        "website": company.website,
        "mission": company.mission,
        "vision": company.vision,
        "unique_selling_proposition": company.unique_selling_proposition,
        "brand_colors": company.brand_colors or {},
        "brand_personality": company.brand_personality or [],
        "brand_tone": company.brand_tone or [],
        "brand_font": company.brand_font,
    }


def product_snapshot(product: Product) -> dict[str, Any]:
    image_paths = [image.image_path for image in sorted(product.images, key=lambda image: image.display_order)]
    if product.main_image and product.main_image not in image_paths:
        image_paths.insert(0, product.main_image)
    return {
        "id": product.id,
        "name": product.product_name,
        "slug": product.slug,
        "sku": product.sku,
        "category": product.category,
        "subcategory": product.subcategory,
        "product_type": product.product_type,
        "target_market": product.target_market,
        "product_positioning": product.product_positioning,
        "description": product.description or product.short_description,
        "short_description": product.short_description,
        "main_image": product.main_image,
        "images": image_paths,
        "price": float(product.price) if product.price is not None else None,
        "discounted_price": float(product.discounted_price) if product.discounted_price is not None else None,
        "currency": product.currency,
        "benefits": product.benefits or [],
        "features": product.features or [],
        "selling_points": product.selling_points or [],
        "marketing_information": product.marketing_information or {},
        "specifications": product.specifications or {},
    }


def poster_dimensions(settings: dict[str, Any] | None) -> dict[str, Any] | None:
    if not settings:
        return None
    width = settings.get("poster_width")
    height = settings.get("poster_height")
    if (
        type(width) is not int
        or type(height) is not int
        or not POSTER_DIMENSION_MIN <= width <= POSTER_DIMENSION_MAX
        or not POSTER_DIMENSION_MIN <= height <= POSTER_DIMENSION_MAX
    ):
        return None
    return {
        "preset_id": settings.get("poster_preset"),
        "width": width,
        "height": height,
        "aspect_ratio": f"{width}:{height}",
    }


def normalize_generated_image(content: bytes, width: int, height: int) -> tuple[bytes, str, str]:
    with Image.open(BytesIO(content)) as source:
        source.load()
        image_format = source.format if source.format in IMAGE_FORMATS else "PNG"
        image = ImageOps.fit(
            ImageOps.exif_transpose(source),
            (width, height),
            method=Image.Resampling.LANCZOS,
        )
        suffix, mime_type = IMAGE_FORMATS[image_format]
        if image_format == "JPEG" and image.mode not in ("RGB", "L"):
            image = image.convert("RGB")
        output = BytesIO()
        image.save(output, format=image_format)
    return output.getvalue(), suffix, mime_type


def campaign_snapshot(campaign: Campaign) -> dict[str, Any]:
    creative_settings = campaign.creative_settings or {}
    return {
        "id": campaign.id,
        "company_id": campaign.company_id,
        "company": campaign.company_snapshot or {},
        "campaign_name": campaign.campaign_name,
        "campaign_slug": campaign.campaign_slug,
        "description": campaign.description,
        "campaign_type": campaign.campaign_type,
        "campaign_objective": campaign.campaign_objective,
        "campaign_theme": campaign.campaign_theme,
        "campaign_status": campaign.campaign_status,
        "start_date": campaign.start_date.isoformat() if campaign.start_date else None,
        "end_date": campaign.end_date.isoformat() if campaign.end_date else None,
        "target_audience": campaign.target_audience or {},
        "advertising_platforms": campaign.advertising_platforms or [],
        "creative_settings": creative_settings,
        "poster_dimensions": poster_dimensions(creative_settings),
        "strategy_settings": campaign.strategy_settings or {},
        "budget": float(campaign.budget) if campaign.budget is not None else None,
        "currency": campaign.currency,
        "daily_budget": float(campaign.daily_budget) if campaign.daily_budget is not None else None,
        "duration_days": campaign.duration_days,
        "priority": campaign.priority,
        "version_number": campaign.version_number,
        "products": [
            {
                "product_id": link.product_id,
                "display_order": link.display_order,
                "is_featured": link.is_featured,
                "product_role": link.product_role,
                "product_snapshot": link.product_snapshot or {},
            }
            for link in campaign.products
        ],
    }


def record_history(
    db: Session,
    campaign: Campaign,
    user_id: int,
    action_type: str,
    description: str,
    previous_data: dict[str, Any] | None = None,
    updated_data: dict[str, Any] | None = None,
) -> CampaignHistory:
    entry = CampaignHistory(
        campaign_id=campaign.id,
        user_id=user_id,
        action_type=action_type,
        action_description=description,
        previous_data=previous_data or {},
        updated_data=updated_data or {},
        version_number=campaign.version_number,
    )
    db.add(entry)
    return entry


def save_campaign_version(db: Session, campaign: Campaign, user_id: int, summary: str) -> CampaignVersion:
    campaign.version_number += 1
    version = CampaignVersion(
        campaign_id=campaign.id,
        version_number=campaign.version_number,
        campaign_snapshot=campaign_snapshot(campaign),
        change_summary=summary,
        created_by=user_id,
    )
    db.add(version)
    return version


def detach_deleted_product(db: Session, product: Product, user_id: int) -> None:
    links = db.query(CampaignProduct).filter(CampaignProduct.product_id == product.id).all()
    for link in links:
        campaign = db.query(Campaign).filter(Campaign.id == link.campaign_id).first()
        if not campaign:
            continue
        if not link.product_snapshot:
            link.product_snapshot = product_snapshot(product)
        link.product_id = None
        record_history(
            db, campaign, user_id, "product_removed",
            f"Product {product.product_name} was deleted; its campaign snapshot was retained.",
            updated_data={"deleted_product_id": product.id, "product_snapshot": link.product_snapshot},
        )


def detach_deleted_company(db: Session, company: Company, user_id: int) -> None:
    campaigns = db.query(Campaign).filter(Campaign.company_id == company.id).all()
    for campaign in campaigns:
        campaign.company_snapshot = company_snapshot(company, campaign.company_snapshot)
        campaign.company_id = None
        record_history(
            db, campaign, user_id, "company_removed",
            "The linked company profile was deleted; the campaign company snapshot was retained.",
            updated_data={"company": campaign.company_snapshot},
        )


def build_campaign_context(db: Session, campaign: Campaign) -> dict[str, Any]:
    company = db.query(Company).filter(Company.id == campaign.company_id).first() if campaign.company_id else None
    products = []
    for link in campaign.products:
        live_product = db.query(Product).filter(Product.id == link.product_id).first() if link.product_id else None
        if live_product and company:
            live_context = build_campaign_product_context(live_product, company)
            product_context = {**(link.product_snapshot or {}), **live_context["product"]}
        else:
            product_context = dict(link.product_snapshot or {})
        products.append({
            "product_id": link.product_id,
            "display_order": link.display_order,
            "is_featured": link.is_featured,
            "product_role": link.product_role,
            "product": product_context,
        })
    company_data = company_snapshot(company, campaign.company_snapshot)
    creative_settings = campaign.creative_settings or {}
    return to_json_safe({
        "campaign_id": campaign.id,
        "company_id": campaign.company_id,
        "company": company_data,
        "campaign_type": campaign.campaign_type,
        "campaign_name": campaign.campaign_name,
        "description": campaign.description,
        "objective": campaign.campaign_objective,
        "theme": campaign.campaign_theme,
        "product_ids": [item["product_id"] for item in products if item["product_id"] is not None],
        "products": products,
        "target_audience": campaign.target_audience or {},
        "platforms": campaign.advertising_platforms or [],
        "creative_settings": creative_settings,
        "poster_dimensions": poster_dimensions(creative_settings),
        "strategy_settings": campaign.strategy_settings or {},
        "budget": float(campaign.budget) if campaign.budget is not None else None,
        "currency": campaign.currency,
    })


def to_json_safe(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, dict):
        return {key: to_json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_json_safe(item) for item in value]
    return value


def get_generation_provider() -> CampaignGenerationProvider | None:
    return None


def process_generation_job(job_id: int, provider: CampaignGenerationProvider | None = None) -> None:
    db: Session = SessionLocal()
    try:
        job = db.query(CampaignGenerationJob).filter(CampaignGenerationJob.id == job_id).first()
        if not job or job.job_status == "cancelled":
            return
        campaign = db.query(Campaign).filter(Campaign.id == job.campaign_id).first()
        if not campaign:
            job.job_status = "failed"
            job.error_message = "Campaign no longer exists."
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
            return
        provider = provider or get_generation_provider()
        job.started_at = datetime.now(timezone.utc)
        job.job_status = "processing"
        job.progress_percentage = 10
        campaign.campaign_status = "generating"
        db.commit()
        if provider is None:
            raise RuntimeError("No campaign generation provider is configured.")

        context = build_campaign_context(db, campaign)
        job.request_payload = context
        result = provider.generate(context)
        job.provider = result.provider
        job.model_name = result.model_name
        response_metadata = dict(result.metadata)
        asset_dimension_metadata = []
        job.progress_percentage = 85
        for output in result.assets:
            content = output.content
            width = output.width
            height = output.height
            mime_type = output.mime_type
            poster = context.get("poster_dimensions")
            is_image = bool(mime_type and mime_type.startswith("image/")) or Path(output.file_name).suffix.lower() in IMAGE_SUFFIXES
            if poster and is_image:
                content, suffix, mime_type = normalize_generated_image(content, poster["width"], poster["height"])
                width, height = poster["width"], poster["height"]
                asset_dimension_metadata.append({
                    "asset_name": output.asset_name,
                    "requested_width": poster["width"],
                    "requested_height": poster["height"],
                    "actual_width": width,
                    "actual_height": height,
                })
            else:
                suffix = Path(output.file_name).suffix or mimetypes.guess_extension(mime_type or "") or ".bin"
            suffix = re.sub(r"[^a-zA-Z0-9.]", "", suffix)[:12] or ".bin"
            directory = CAMPAIGN_ASSET_DIR / str(campaign.id)
            directory.mkdir(parents=True, exist_ok=True)
            filename = f"{uuid.uuid4().hex}{suffix}"
            path = directory / filename
            path.write_bytes(content)
            db.add(CampaignAsset(
                campaign_id=campaign.id,
                generation_job_id=job.id,
                asset_type=output.asset_type,
                asset_name=output.asset_name[:200],
                file_name=filename,
                file_path=str(path),
                mime_type=mime_type,
                file_size=len(content),
                width=width,
                height=height,
                aspect_ratio=f"{width}:{height}" if width and height else None,
                platform=output.platform,
                prompt_used=output.prompt_used,
                model_name=result.model_name,
                generation_status="completed",
                version_number=campaign.version_number,
            ))
        if context.get("poster_dimensions"):
            response_metadata["poster_dimensions"] = {
                "requested": context["poster_dimensions"],
                "assets": asset_dimension_metadata,
            }
        job.response_metadata = response_metadata
        db.flush()
        if result.assets and result.errors:
            job.job_status = "partially_completed"
            campaign.campaign_status = "partially_completed"
            job.error_message = "; ".join(result.errors)[:4000]
            action = "generation_partially_completed"
            description = "Campaign generation completed with some failed outputs."
        elif result.assets:
            job.job_status = "completed"
            campaign.campaign_status = "completed"
            job.error_message = None
            action = "generation_completed"
            description = "Campaign generation completed successfully."
        else:
            job.job_status = "failed"
            campaign.campaign_status = "failed"
            job.error_message = "; ".join(result.errors) or "The provider returned no campaign assets."
            action = "generation_failed"
            description = job.error_message
        job.progress_percentage = 100
        job.completed_at = datetime.now(timezone.utc)
        record_history(
            db, campaign, campaign.created_by, action, description,
            updated_data={"generation_job_id": job.id, "job_status": job.job_status},
        )
        db.commit()
    except Exception as error:
        logger.exception("Campaign generation job %s failed", job_id)
        db.rollback()
        job = db.query(CampaignGenerationJob).filter(CampaignGenerationJob.id == job_id).first()
        if job and job.job_status != "cancelled":
            campaign = db.query(Campaign).filter(Campaign.id == job.campaign_id).first()
            job.job_status = "failed"
            job.error_message = str(error)[:4000]
            job.progress_percentage = 100
            job.completed_at = datetime.now(timezone.utc)
            if campaign:
                campaign.campaign_status = "failed"
                record_history(
                    db, campaign, campaign.created_by, "generation_failed",
                    f"Campaign generation failed: {job.error_message}",
                    updated_data={"generation_job_id": job.id, "job_status": job.job_status},
                )
            db.commit()
    finally:
        db.close()


def _safe_upload_file(path: str) -> Path | None:
    if not path.startswith("/uploads/"):
        return None
    relative = PurePosixPath(path.removeprefix("/uploads/"))
    if ".." in relative.parts:
        return None
    candidate = (UPLOADS_ROOT / Path(*relative.parts)).resolve()
    try:
        candidate.relative_to(UPLOADS_ROOT.resolve())
    except ValueError:
        return None
    return candidate if candidate.is_file() else None


def _pdf_bytes(title: str, paragraphs: list[str]) -> bytes:
    lines: list[str] = []
    for paragraph in [title, "", *paragraphs]:
        safe = paragraph.encode("ascii", "replace").decode("ascii")
        lines.extend(textwrap.wrap(safe, width=88) or [""])
    lines = lines[:58]
    stream_lines = ["BT", "/F1 15 Tf", "50 790 Td"]
    for index, line in enumerate(lines):
        if index == 1:
            stream_lines.append("/F1 10 Tf")
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if index:
            stream_lines.append("0 -13 Td")
        stream_lines.append(f"({escaped}) Tj")
    stream_lines.append("ET")
    stream = "\n".join(stream_lines).encode("ascii")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode("ascii") + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    output = BytesIO()
    output.write(b"%PDF-1.4\n")
    offsets = [0]
    for index, obj in enumerate(objects, start=1):
        offsets.append(output.tell())
        output.write(f"{index} 0 obj\n".encode("ascii"))
        output.write(obj)
        output.write(b"\nendobj\n")
    xref_offset = output.tell()
    output.write(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    output.write(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        output.write(f"{offset:010d} 00000 n \n".encode("ascii"))
    output.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode("ascii")
    )
    return output.getvalue()


def build_campaign_export(db: Session, campaign: Campaign) -> bytes:
    archive = BytesIO()
    snapshot = campaign_snapshot(campaign)
    assets = db.query(CampaignAsset).filter(CampaignAsset.campaign_id == campaign.id).order_by(CampaignAsset.id).all()
    manifest = {
        "campaign_id": campaign.id,
        "campaign_name": campaign.campaign_name,
        "company": campaign.company_snapshot or {},
        "product_ids": [item["product_id"] for item in snapshot["products"]],
        "campaign_type": campaign.campaign_type,
        "poster_dimensions": snapshot["poster_dimensions"],
        "campaign_version": campaign.version_number,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "included_assets": [
            {"id": asset.id, "name": asset.asset_name, "type": asset.asset_type, "mime_type": asset.mime_type}
            for asset in assets
        ],
    }
    with zipfile.ZipFile(archive, mode="w", compression=zipfile.ZIP_DEFLATED) as package:
        package.writestr("Campaign_Export/campaign_details.json", json.dumps(snapshot, indent=2, default=str))
        package.writestr("Campaign_Export/manifest.json", json.dumps(manifest, indent=2, default=str))
        package.writestr(
            "Campaign_Export/README.txt",
            "CampaignAI export. AI-generated content is included only when present in Generated_Assets.\n",
        )
        report_lines = [
            f"Company: {(campaign.company_snapshot or {}).get('company_name', 'Unavailable')}",
            f"Campaign type: {campaign.campaign_type}",
            f"Status: {campaign.campaign_status}",
            f"Objective: {campaign.campaign_objective or 'Not set'}",
            f"Platforms: {', '.join(campaign.advertising_platforms or []) or 'Not set'}",
            f"Poster dimensions: {snapshot['poster_dimensions'] or 'Not set'}",
            f"Generated assets: {len(assets)}",
        ]
        package.writestr("Campaign_Export/campaign_report.pdf", _pdf_bytes(campaign.campaign_name, report_lines))
        package.writestr(
            "Campaign_Export/marketing_strategy.pdf",
            _pdf_bytes(
                f"{campaign.campaign_name} - Strategy",
                [json.dumps(campaign.strategy_settings or {}, indent=2, default=str)]
                if campaign.strategy_settings else ["No AI-generated strategy is available for this campaign."],
            ),
        )
        copy_sections = []
        for asset in assets:
            if asset.mime_type and asset.mime_type.startswith("text/") and Path(asset.file_path).is_file():
                copy_sections.append(f"## {asset.asset_name}\n{Path(asset.file_path).read_text(encoding='utf-8', errors='replace')}")
        package.writestr("Campaign_Export/marketing_copy.txt", "\n\n".join(copy_sections))
        package.writestr(
            "Campaign_Export/Product_References/product_information.json",
            json.dumps(snapshot["products"], indent=2, default=str),
        )
        for asset in assets:
            source = Path(asset.file_path)
            if not source.is_file():
                continue
            folder = "Generated_Images" if asset.mime_type and asset.mime_type.startswith("image/") else "Generated_Assets"
            package.write(source, f"Campaign_Export/{folder}/{asset.file_name}")
        included_images: set[str] = set()
        for item in snapshot["products"]:
            product_data = item.get("product_snapshot") or {}
            for image_path in product_data.get("images", []):
                source = _safe_upload_file(image_path)
                if source and str(source) not in included_images:
                    included_images.add(str(source))
                    package.write(
                        source,
                        f"Campaign_Export/Product_References/{item.get('product_id') or 'deleted'}_{source.name}",
                    )
    return archive.getvalue()

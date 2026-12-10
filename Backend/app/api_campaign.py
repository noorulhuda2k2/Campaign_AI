import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .campaign_schemas import (
    CampaignAssetResponse,
    CampaignCreate,
    CampaignDownloadResponse,
    CampaignHistoryResponse,
    CampaignProductInput,
    CampaignProductsInput,
    CampaignUpdate,
    CampaignVersionResponse,
)
from .campaign_service import (
    CAMPAIGN_DOWNLOAD_DIR,
    build_campaign_context,
    build_campaign_export,
    campaign_snapshot,
    company_snapshot,
    process_generation_job,
    product_snapshot,
    record_history,
    save_campaign_version,
    slugify_campaign,
)
from .database import get_db
from .main import get_current_user
from .models import (
    Campaign,
    CampaignAsset,
    CampaignDownload,
    CampaignGenerationJob,
    CampaignHistory,
    CampaignProduct,
    CampaignVersion,
    Company,
    Product,
    User,
)

router = APIRouter(prefix="/api/v1", tags=["Campaign Management"])

CAMPAIGN_STATUSES = {
    "draft", "ready", "queued", "generating", "completed",
    "partially_completed", "failed", "archived",
}


def get_owned_campaign(db: Session, user_id: int, campaign_id: int) -> Campaign:
    campaign = db.query(Campaign).filter(
        Campaign.id == campaign_id,
        Campaign.created_by == user_id,
        Campaign.deleted_at.is_(None),
    ).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return campaign


def serialize_campaign_product(link: CampaignProduct) -> dict:
    return {
        "id": link.id,
        "product_id": link.product_id,
        "display_order": link.display_order,
        "is_featured": link.is_featured,
        "product_role": link.product_role,
        "product_snapshot": link.product_snapshot or {},
    }


def serialize_campaign(campaign: Campaign) -> dict:
    return {
        "id": campaign.id,
        "company_id": campaign.company_id,
        "created_by": campaign.created_by,
        "company_snapshot": campaign.company_snapshot or {},
        "campaign_name": campaign.campaign_name,
        "campaign_slug": campaign.campaign_slug,
        "description": campaign.description,
        "campaign_type": campaign.campaign_type,
        "campaign_objective": campaign.campaign_objective,
        "campaign_theme": campaign.campaign_theme,
        "campaign_status": campaign.campaign_status,
        "start_date": campaign.start_date,
        "end_date": campaign.end_date,
        "target_audience": campaign.target_audience or {},
        "advertising_platforms": campaign.advertising_platforms or [],
        "creative_settings": campaign.creative_settings or {},
        "strategy_settings": campaign.strategy_settings or {},
        "budget": float(campaign.budget) if campaign.budget is not None else None,
        "currency": campaign.currency,
        "daily_budget": float(campaign.daily_budget) if campaign.daily_budget is not None else None,
        "duration_days": campaign.duration_days,
        "priority": campaign.priority,
        "version_number": campaign.version_number,
        "generated_asset_count": len(campaign.assets),
        "products": [serialize_campaign_product(link) for link in campaign.products],
        "created_at": campaign.created_at,
        "updated_at": campaign.updated_at,
        "deleted_at": campaign.deleted_at,
    }


def serialize_job(job: CampaignGenerationJob) -> dict:
    return {
        "id": job.id,
        "campaign_id": job.campaign_id,
        "generation_type": job.generation_type,
        "provider": job.provider,
        "model_name": job.model_name,
        "job_status": job.job_status,
        "progress_percentage": job.progress_percentage,
        "request_payload": job.request_payload or {},
        "response_metadata": job.response_metadata or {},
        "error_message": job.error_message,
        "started_at": job.started_at,
        "completed_at": job.completed_at,
        "created_at": job.created_at,
        "generated_asset_count": len(job.assets),
    }


def unique_campaign_slug(db: Session, company_id: int, value: str, exclude_id: int | None = None) -> str:
    base = slugify_campaign(value)
    candidate = base
    suffix = 2
    while True:
        query = db.query(Campaign.id).filter(
            Campaign.company_id == company_id, Campaign.campaign_slug == candidate
        )
        if exclude_id is not None:
            query = query.filter(Campaign.id != exclude_id)
        if not query.first():
            return candidate
        candidate = f"{base}-{suffix}"
        suffix += 1


def owned_company(db: Session, user_id: int, company_id: int) -> Company:
    company = db.query(Company).filter(Company.id == company_id, Company.user_id == user_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company profile not found")
    return company


def validate_campaign_products(
    db: Session,
    company_id: int,
    campaign_type: str,
    product_ids: list[int],
    campaign_status: str,
) -> list[Product]:
    if len(product_ids) != len(set(product_ids)):
        raise HTTPException(status_code=422, detail="A product can only be selected once")
    if campaign_type == "single_product" and len(product_ids) != 1:
        raise HTTPException(status_code=422, detail="Single-product campaigns require exactly one product")
    if campaign_type == "multi_product" and campaign_status != "draft" and len(product_ids) < 2:
        raise HTTPException(status_code=422, detail="Multi-product campaigns need at least two products before submission")
    if product_ids:
        products = db.query(Product).filter(
            Product.company_id == company_id, Product.id.in_(product_ids)
        ).all()
        by_id = {product.id: product for product in products}
        if len(by_id) != len(product_ids):
            raise HTTPException(status_code=422, detail="One or more selected products do not belong to this company")
        return [by_id[product_id] for product_id in product_ids]
    return []


def replace_campaign_products(
    db: Session,
    campaign: Campaign,
    products: list[Product],
    metadata: dict[int, CampaignProductInput] | None = None,
) -> None:
    if campaign.products:
        campaign.products.clear()
        db.flush()
    metadata = metadata or {}
    for order, product in enumerate(products):
        item = metadata.get(product.id)
        campaign.products.append(CampaignProduct(
            product=product,
            display_order=item.display_order if item else order,
            is_featured=item.is_featured if item else False,
            product_role=item.product_role if item else None,
            product_snapshot=product_snapshot(product),
        ))


def add_version_one(db: Session, campaign: Campaign, user_id: int) -> None:
    db.add(CampaignVersion(
        campaign_id=campaign.id,
        version_number=1,
        campaign_snapshot=campaign_snapshot(campaign),
        change_summary="Campaign created",
        created_by=user_id,
    ))


def check_product_count(campaign_type: str, product_count: int, campaign_status: str) -> None:
    if campaign_type == "single_product" and product_count != 1:
        raise HTTPException(status_code=422, detail="Single-product campaigns require exactly one product")
    if campaign_type == "multi_product" and campaign_status != "draft" and product_count < 2:
        raise HTTPException(status_code=422, detail="Multi-product campaigns need at least two products before submission")


@router.get("/campaigns/companies")
def list_campaign_companies(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    companies = db.query(Company).filter(Company.user_id == user.id).order_by(Company.id).all()
    return [
        {
            "id": company.id,
            "company_name": company.company_name,
            "brand_name": company.brand_name,
            "company_logo": company.company_logo,
            "primary_industry": company.primary_industry,
            "business_niche": company.business_niche,
        }
        for company in companies
    ]


@router.get("/campaigns/stats")
def campaign_statistics(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    base = db.query(Campaign).filter(Campaign.created_by == user.id, Campaign.deleted_at.is_(None))
    count_for = lambda *statuses: base.filter(Campaign.campaign_status.in_(statuses)).count()
    assets = db.query(func.count(CampaignAsset.id)).join(Campaign).filter(
        Campaign.created_by == user.id, Campaign.deleted_at.is_(None)
    ).scalar() or 0
    return {
        "total_campaigns": base.count(),
        "active_campaigns": count_for("ready", "queued", "generating"),
        "draft_campaigns": count_for("draft"),
        "completed_campaigns": count_for("completed", "partially_completed"),
        "campaigns_in_generation": count_for("queued", "generating"),
        "failed_campaigns": count_for("failed"),
        "total_generated_assets": assets,
    }


@router.get("/campaigns/history", response_model=list[CampaignHistoryResponse])
def campaign_history(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return db.query(CampaignHistory).join(Campaign).filter(
        Campaign.created_by == user.id
    ).order_by(CampaignHistory.created_at.desc()).offset(offset).limit(limit).all()


@router.get("/campaigns")
def list_campaigns(
    q: str | None = None,
    campaign_status: str | None = None,
    campaign_type: str | None = None,
    sort: str = "updated_desc",
    include_archived: bool = False,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if campaign_status and campaign_status not in CAMPAIGN_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid campaign status")
    sort_options = {
        "updated_desc": Campaign.updated_at.desc(),
        "created_desc": Campaign.created_at.desc(),
        "created_asc": Campaign.created_at.asc(),
        "name_asc": Campaign.campaign_name.asc(),
        "name_desc": Campaign.campaign_name.desc(),
    }
    if sort not in sort_options:
        raise HTTPException(status_code=422, detail="Invalid campaign sort order")
    query = db.query(Campaign).filter(
        Campaign.created_by == user.id, Campaign.deleted_at.is_(None)
    )
    if not include_archived:
        query = query.filter(Campaign.campaign_status != "archived")
    if campaign_status:
        query = query.filter(Campaign.campaign_status == campaign_status)
    if campaign_type:
        query = query.filter(Campaign.campaign_type == campaign_type)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(or_(
            Campaign.campaign_name.ilike(pattern),
            Campaign.description.ilike(pattern),
            Campaign.campaign_objective.ilike(pattern),
        ))
    total = query.count()
    campaigns = query.order_by(sort_options[sort]).offset(offset).limit(limit).all()
    return {"items": [serialize_campaign(campaign) for campaign in campaigns], "total": total}


@router.post("/campaigns", status_code=status.HTTP_201_CREATED)
def create_campaign(
    payload: CampaignCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    company = owned_company(db, user.id, payload.company_id)
    products = validate_campaign_products(
        db, company.id, payload.campaign_type, payload.product_ids, payload.campaign_status
    )
    data = payload.model_dump(exclude={"product_ids", "company_id"})
    campaign = Campaign(
        company_id=company.id,
        created_by=user.id,
        company_snapshot=company_snapshot(company),
        campaign_slug=unique_campaign_slug(db, company.id, payload.campaign_name),
        **data,
    )
    replace_campaign_products(db, campaign, products)
    db.add(campaign)
    try:
        db.flush()
        add_version_one(db, campaign, user.id)
        record_history(db, campaign, user.id, "created", "Campaign created.", updated_data=campaign_snapshot(campaign))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A campaign with this name already exists")
    db.refresh(campaign)
    return serialize_campaign(campaign)


@router.get("/campaigns/{campaign_id}")
def get_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return serialize_campaign(get_owned_campaign(db, user.id, campaign_id))


@router.put("/campaigns/{campaign_id}")
@router.patch("/campaigns/{campaign_id}")
def update_campaign(
    campaign_id: int,
    changes: CampaignUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    previous = campaign_snapshot(campaign)
    data = changes.model_dump(exclude_unset=True)
    product_ids = data.pop("product_ids", None)
    company = db.query(Company).filter(Company.id == campaign.company_id).first() if campaign.company_id else None
    if data.get("campaign_name") is not None and company:
        campaign.campaign_slug = unique_campaign_slug(
            db, company.id, data["campaign_name"], exclude_id=campaign.id
        )
    campaign_type = data.get("campaign_type", campaign.campaign_type)
    campaign_status = data.get("campaign_status", campaign.campaign_status)
    if product_ids is None:
        products = [link.product for link in campaign.products if link.product is not None]
        if campaign_type != campaign.campaign_type:
            check_product_count(campaign_type, len(products), campaign_status)
        elif campaign_status != "draft":
            check_product_count(campaign_type, len(products), campaign_status)
    else:
        if not company:
            raise HTTPException(status_code=409, detail="The campaign's company profile is no longer available")
        products = validate_campaign_products(db, company.id, campaign_type, product_ids, campaign_status)
        replace_campaign_products(db, campaign, products)
    for field, value in data.items():
        setattr(campaign, field, value)
    if data.get("currency") is not None:
        campaign.currency = data["currency"].strip().upper()
    if campaign.start_date and campaign.end_date and campaign.end_date < campaign.start_date:
        raise HTTPException(status_code=422, detail="End date must be on or after the start date")
    campaign.updated_at = datetime.now(timezone.utc)
    try:
        save_campaign_version(db, campaign, user.id, "Campaign configuration updated")
        record_history(
            db, campaign, user.id, "updated", "Campaign configuration updated.",
            previous_data=previous, updated_data=campaign_snapshot(campaign),
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Campaign update conflicts with an existing campaign")
    db.refresh(campaign)
    return serialize_campaign(campaign)


@router.delete("/campaigns/{campaign_id}")
def delete_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    previous = campaign_snapshot(campaign)
    campaign.deleted_at = datetime.now(timezone.utc)
    campaign.campaign_status = "archived"
    campaign.updated_at = datetime.now(timezone.utc)
    record_history(db, campaign, user.id, "deleted", "Campaign moved to deleted/archived state.", previous_data=previous)
    db.commit()
    return {"message": "Campaign archived and hidden from active lists"}


@router.post("/campaigns/{campaign_id}/archive")
def archive_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    previous_status = campaign.campaign_status
    campaign.campaign_status = "archived"
    campaign.updated_at = datetime.now(timezone.utc)
    record_history(
        db, campaign, user.id, "archived", "Campaign archived.",
        previous_data={"campaign_status": previous_status}, updated_data={"campaign_status": "archived"},
    )
    db.commit()
    return serialize_campaign(campaign)


@router.post("/campaigns/{campaign_id}/duplicate", status_code=status.HTTP_201_CREATED)
def duplicate_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    source = get_owned_campaign(db, user.id, campaign_id)
    company = db.query(Company).filter(Company.id == source.company_id, Company.user_id == user.id).first()
    if not company:
        raise HTTPException(status_code=409, detail="The campaign's company profile is no longer available")
    product_ids = [link.product_id for link in source.products if link.product_id is not None]
    check_product_count(source.campaign_type, len(product_ids), "ready")
    products = validate_campaign_products(db, company.id, source.campaign_type, product_ids, "ready")
    clone = Campaign(
        company_id=company.id,
        created_by=user.id,
        company_snapshot=source.company_snapshot or company_snapshot(company),
        campaign_name=f"{source.campaign_name} (Copy)",
        campaign_slug=unique_campaign_slug(db, company.id, f"{source.campaign_name} Copy"),
        description=source.description,
        campaign_type=source.campaign_type,
        campaign_objective=source.campaign_objective,
        campaign_theme=source.campaign_theme,
        campaign_status="draft",
        start_date=source.start_date,
        end_date=source.end_date,
        target_audience=source.target_audience or {},
        advertising_platforms=source.advertising_platforms or [],
        creative_settings=source.creative_settings or {},
        strategy_settings=source.strategy_settings or {},
        budget=source.budget,
        currency=source.currency,
        daily_budget=source.daily_budget,
        duration_days=source.duration_days,
        priority=source.priority,
    )
    replace_campaign_products(db, clone, products)
    db.add(clone)
    db.flush()
    add_version_one(db, clone, user.id)
    record_history(db, clone, user.id, "duplicated", f"Duplicated from campaign {source.id}.")
    db.commit()
    db.refresh(clone)
    return serialize_campaign(clone)


@router.get("/campaigns/{campaign_id}/products")
def get_campaign_products(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    return [serialize_campaign_product(link) for link in campaign.products]


@router.post("/campaigns/{campaign_id}/products")
def add_campaign_products(
    campaign_id: int,
    payload: CampaignProductsInput,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    company = db.query(Company).filter(Company.id == campaign.company_id, Company.user_id == user.id).first()
    if not company:
        raise HTTPException(status_code=409, detail="The campaign's company profile is no longer available")
    existing_ids = {link.product_id for link in campaign.products if link.product_id is not None}
    requested_ids = [item.product_id for item in payload.products]
    if len(requested_ids) != len(set(requested_ids)) or existing_ids.intersection(requested_ids):
        raise HTTPException(status_code=409, detail="A product cannot be added to a campaign more than once")
    if campaign.campaign_type == "single_product" and len(existing_ids) + len(requested_ids) > 1:
        raise HTTPException(status_code=422, detail="Single-product campaigns can contain only one product")
    products = validate_campaign_products(db, company.id, "multi_product", requested_ids, "draft")
    metadata = {item.product_id: item for item in payload.products}
    previous = campaign_snapshot(campaign)
    for product in products:
        item = metadata[product.id]
        campaign.products.append(CampaignProduct(
            product=product,
            display_order=item.display_order,
            is_featured=item.is_featured,
            product_role=item.product_role,
            product_snapshot=product_snapshot(product),
        ))
    save_campaign_version(db, campaign, user.id, "Products added")
    record_history(
        db, campaign, user.id, "products_added", "Products added to campaign.",
        previous_data=previous, updated_data=campaign_snapshot(campaign),
    )
    db.commit()
    return [serialize_campaign_product(link) for link in campaign.products]


@router.delete("/campaigns/{campaign_id}/products/{product_id}")
def remove_campaign_product(
    campaign_id: int,
    product_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    link = next((item for item in campaign.products if item.product_id == product_id), None)
    if not link:
        raise HTTPException(status_code=404, detail="Campaign product not found")
    remaining = sum(item.product_id is not None for item in campaign.products) - 1
    check_product_count(campaign.campaign_type, remaining, campaign.campaign_status)
    previous = campaign_snapshot(campaign)
    campaign.products.remove(link)
    save_campaign_version(db, campaign, user.id, "Product removed")
    record_history(
        db, campaign, user.id, "product_removed", "Product removed from campaign.",
        previous_data=previous, updated_data=campaign_snapshot(campaign),
    )
    db.commit()
    return {"message": "Product removed from campaign"}


@router.get("/campaigns/{campaign_id}/history", response_model=list[CampaignHistoryResponse])
def get_campaign_history(
    campaign_id: int,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    return db.query(CampaignHistory).filter(
        CampaignHistory.campaign_id == campaign.id
    ).order_by(CampaignHistory.created_at.desc()).offset(offset).limit(limit).all()


@router.get("/campaigns/{campaign_id}/versions", response_model=list[CampaignVersionResponse])
def get_campaign_versions(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    return db.query(CampaignVersion).filter(
        CampaignVersion.campaign_id == campaign.id
    ).order_by(CampaignVersion.version_number.desc()).all()


@router.post("/campaigns/{campaign_id}/versions/{version_number}/restore")
def restore_campaign_version(
    campaign_id: int,
    version_number: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    version = db.query(CampaignVersion).filter(
        CampaignVersion.campaign_id == campaign.id,
        CampaignVersion.version_number == version_number,
    ).first()
    if not version:
        raise HTTPException(status_code=404, detail="Campaign version not found")
    snapshot = version.campaign_snapshot
    product_ids = [item["product_id"] for item in snapshot.get("products", []) if item.get("product_id")]
    company = db.query(Company).filter(Company.id == campaign.company_id, Company.user_id == user.id).first()
    if not company:
        raise HTTPException(status_code=409, detail="The campaign's company profile is no longer available")
    products = validate_campaign_products(
        db, company.id, snapshot["campaign_type"], product_ids, snapshot["campaign_status"]
    )
    previous = campaign_snapshot(campaign)
    scalar_fields = (
        "campaign_name", "description", "campaign_type", "campaign_objective", "campaign_theme",
        "campaign_status", "target_audience", "advertising_platforms", "creative_settings",
        "strategy_settings", "budget", "currency", "daily_budget", "duration_days", "priority",
    )
    for field in scalar_fields:
        if field in snapshot:
            setattr(campaign, field, snapshot[field])
    from datetime import date
    campaign.start_date = date.fromisoformat(snapshot["start_date"]) if snapshot.get("start_date") else None
    campaign.end_date = date.fromisoformat(snapshot["end_date"]) if snapshot.get("end_date") else None
    replace_campaign_products(db, campaign, products)
    campaign.campaign_slug = unique_campaign_slug(
        db, company.id, campaign.campaign_name, exclude_id=campaign.id
    )
    save_campaign_version(db, campaign, user.id, f"Restored version {version_number}")
    record_history(
        db, campaign, user.id, "version_restored", f"Restored campaign version {version_number}.",
        previous_data=previous, updated_data=campaign_snapshot(campaign),
    )
    db.commit()
    db.refresh(campaign)
    return serialize_campaign(campaign)


@router.get("/campaigns/{campaign_id}/assets")
def list_campaign_assets(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    assets = db.query(CampaignAsset).filter(CampaignAsset.campaign_id == campaign.id).order_by(
        CampaignAsset.created_at.desc()
    ).all()
    return [
        CampaignAssetResponse.model_validate(asset).model_dump() | {
            "download_url": f"/api/v1/campaign-assets/{asset.id}/file"
        }
        for asset in assets
    ]


def get_owned_asset(db: Session, user_id: int, asset_id: int) -> CampaignAsset:
    asset = db.query(CampaignAsset).join(Campaign).filter(
        CampaignAsset.id == asset_id,
        Campaign.created_by == user_id,
        Campaign.deleted_at.is_(None),
    ).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Campaign asset not found")
    return asset


@router.get("/campaign-assets/{asset_id}")
def get_campaign_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    asset = get_owned_asset(db, user.id, asset_id)
    data = CampaignAssetResponse.model_validate(asset).model_dump()
    data["download_url"] = f"/api/v1/campaign-assets/{asset.id}/file"
    return data


@router.get("/campaign-assets/{asset_id}/file")
def download_campaign_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    asset = get_owned_asset(db, user.id, asset_id)
    path = Path(asset.file_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Campaign asset file is unavailable")
    return FileResponse(path, media_type=asset.mime_type or "application/octet-stream", filename=asset.file_name)


@router.post("/campaign-assets/{asset_id}/regenerate", status_code=status.HTTP_202_ACCEPTED)
def regenerate_campaign_asset(
    asset_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    asset = get_owned_asset(db, user.id, asset_id)
    campaign = get_owned_campaign(db, user.id, asset.campaign_id)
    context = build_campaign_context(db, campaign)
    context["asset_to_regenerate"] = {
        "asset_id": asset.id, "asset_type": asset.asset_type, "asset_name": asset.asset_name,
    }
    job = CampaignGenerationJob(
        campaign_id=campaign.id,
        generation_type=f"regenerate:{asset.asset_type}",
        job_status="pending",
        request_payload=context,
    )
    db.add(job)
    campaign.campaign_status = "queued"
    record_history(
        db, campaign, user.id, "asset_regeneration_started",
        f"Regeneration requested for asset {asset.asset_name}.",
        updated_data={"asset_id": asset.id},
    )
    db.commit()
    db.refresh(job)
    background_tasks.add_task(process_generation_job, job.id)
    return serialize_job(job)


@router.delete("/campaign-assets/{asset_id}")
def delete_campaign_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    asset = get_owned_asset(db, user.id, asset_id)
    campaign = get_owned_campaign(db, user.id, asset.campaign_id)
    path = Path(asset.file_path)
    if path.is_file():
        path.unlink()
    record_history(
        db, campaign, user.id, "asset_deleted",
        f"Generated asset {asset.asset_name} was deleted.",
        previous_data={"asset_id": asset.id, "asset_name": asset.asset_name},
    )
    db.delete(asset)
    db.commit()
    return {"message": "Campaign asset deleted"}


@router.post("/campaigns/{campaign_id}/generate", status_code=status.HTTP_202_ACCEPTED)
def generate_campaign(
    campaign_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    products = [link.product for link in campaign.products if link.product is not None]
    check_product_count(campaign.campaign_type, len(products), "ready")
    if not campaign.company_id:
        raise HTTPException(status_code=409, detail="The campaign's company profile is no longer available")
    for link in campaign.products:
        if link.product:
            link.product_snapshot = product_snapshot(link.product)
    save_campaign_version(db, campaign, user.id, "Campaign queued for generation")
    job = CampaignGenerationJob(
        campaign_id=campaign.id,
        generation_type="full_campaign",
        job_status="pending",
        request_payload=build_campaign_context(db, campaign),
    )
    db.add(job)
    campaign.campaign_status = "queued"
    campaign.updated_at = datetime.now(timezone.utc)
    db.flush()
    record_history(
        db, campaign, user.id, "generation_started", "Campaign generation job was queued.",
        updated_data={"generation_job_id": job.id},
    )
    db.commit()
    db.refresh(job)
    background_tasks.add_task(process_generation_job, job.id)
    return serialize_job(job)


@router.get("/campaigns/{campaign_id}/generation-jobs")
def list_generation_jobs(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    jobs = db.query(CampaignGenerationJob).filter(
        CampaignGenerationJob.campaign_id == campaign.id
    ).order_by(CampaignGenerationJob.created_at.desc()).all()
    return [serialize_job(job) for job in jobs]


def get_owned_job(db: Session, user_id: int, job_id: int) -> CampaignGenerationJob:
    job = db.query(CampaignGenerationJob).join(Campaign).filter(
        CampaignGenerationJob.id == job_id,
        Campaign.created_by == user_id,
        Campaign.deleted_at.is_(None),
    ).first()
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found")
    return job


@router.get("/generation-jobs/{job_id}")
def get_generation_job(
    job_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return serialize_job(get_owned_job(db, user.id, job_id))


@router.post("/generation-jobs/{job_id}/cancel")
def cancel_generation_job(
    job_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = get_owned_job(db, user.id, job_id)
    if job.job_status not in {"pending", "queued", "processing"}:
        raise HTTPException(status_code=409, detail="This generation job can no longer be cancelled")
    job.job_status = "cancelled"
    job.completed_at = datetime.now(timezone.utc)
    campaign = db.query(Campaign).filter(Campaign.id == job.campaign_id).first()
    if campaign:
        campaign.campaign_status = "draft"
        record_history(
            db, campaign, user.id, "generation_cancelled", "Campaign generation was cancelled.",
            updated_data={"generation_job_id": job.id},
        )
    db.commit()
    return serialize_job(job)


@router.get("/campaigns/{campaign_id}/downloads")
def list_campaign_downloads(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    downloads = db.query(CampaignDownload).filter(
        CampaignDownload.campaign_id == campaign.id
    ).order_by(CampaignDownload.created_at.desc()).all()
    return [
        CampaignDownloadResponse.model_validate(item).model_dump() | {
            "file_url": f"/api/v1/campaign-downloads/{item.id}/file"
        }
        for item in downloads
    ]


@router.post("/campaigns/{campaign_id}/export", status_code=status.HTTP_201_CREATED)
def export_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    campaign = get_owned_campaign(db, user.id, campaign_id)
    archive = build_campaign_export(db, campaign)
    storage_key = f"{uuid.uuid4().hex}.zip"
    path = CAMPAIGN_DOWNLOAD_DIR / storage_key
    path.write_bytes(archive)
    download = CampaignDownload(
        campaign_id=campaign.id,
        version_id=db.query(CampaignVersion).filter(
            CampaignVersion.campaign_id == campaign.id,
            CampaignVersion.version_number == campaign.version_number,
        ).with_entities(CampaignVersion.id).scalar(),
        download_name=f"{campaign.campaign_slug}-campaign-export.zip",
        export_format="zip",
        storage_key=str(path),
        file_size=len(archive),
        download_status="completed",
        created_by=user.id,
    )
    db.add(download)
    record_history(db, campaign, user.id, "downloaded", "Complete campaign export was created.",
                   updated_data={"download_name": download.download_name})
    db.commit()
    db.refresh(download)
    data = CampaignDownloadResponse.model_validate(download).model_dump()
    data["file_url"] = f"/api/v1/campaign-downloads/{download.id}/file"
    return data


@router.get("/campaign-downloads/{download_id}")
def get_campaign_download(
    download_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    download = db.query(CampaignDownload).join(Campaign).filter(
        CampaignDownload.id == download_id,
        Campaign.created_by == user.id,
        Campaign.deleted_at.is_(None),
    ).first()
    if not download:
        raise HTTPException(status_code=404, detail="Campaign download not found")
    data = CampaignDownloadResponse.model_validate(download).model_dump()
    data["file_url"] = f"/api/v1/campaign-downloads/{download.id}/file"
    return data


@router.get("/campaign-downloads/{download_id}/file")
def download_campaign_export(
    download_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    download = db.query(CampaignDownload).join(Campaign).filter(
        CampaignDownload.id == download_id,
        Campaign.created_by == user.id,
        Campaign.deleted_at.is_(None),
    ).first()
    if not download:
        raise HTTPException(status_code=404, detail="Campaign download not found")
    path = Path(download.storage_key)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Campaign export file is unavailable")
    return FileResponse(path, media_type="application/zip", filename=download.download_name)

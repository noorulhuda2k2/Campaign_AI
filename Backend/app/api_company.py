import re
import shutil
import uuid
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from PIL import Image
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .campaign_service import detach_deleted_company, detach_deleted_product
from .company_schemas import (
    BrandAssetResponse,
    CompanyPayload,
    CompanyResponse,
    ProductPayload,
    ProductResponse,
)
from .core.config import BRAND_ASSET_DIR, COMPANY_LOGO_DIR, PRODUCT_IMAGE_DIR
from .database import get_db
from .main import get_current_user
from .models import (
    BrandAsset,
    Campaign,
    CampaignProduct,
    Company,
    Product,
    ProductImage,
    User,
)
from .product_service import build_campaign_product_context

router = APIRouter(prefix="/api/v1", tags=["Company Profiles"])

for directory in (COMPANY_LOGO_DIR, PRODUCT_IMAGE_DIR, BRAND_ASSET_DIR):
    directory.mkdir(parents=True, exist_ok=True)


def get_company(db: Session, user_id: int) -> Company:
    company = db.query(Company).filter(Company.user_id == user_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company profile not found")
    return company


def get_owned_product(db: Session, company_id: int, product_id: int) -> Product:
    product = db.query(Product).filter(Product.id == product_id, Product.company_id == company_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "product"


def unique_product_slug(db: Session, company_id: int, value: str, exclude_id: int | None = None) -> str:
    base = slugify(value)
    candidate = base
    suffix = 2
    while True:
        query = db.query(Product).filter(Product.company_id == company_id, Product.slug == candidate)
        if exclude_id is not None:
            query = query.filter(Product.id != exclude_id)
        if not query.first():
            return candidate
        candidate = f"{base}-{suffix}"
        suffix += 1


def validate_product_data(data: dict, product: Product | None = None) -> None:
    price = data.get("price", product.price if product else None)
    sale_price = data.get("discounted_price", product.discounted_price if product else None)
    if price is not None and sale_price is not None and sale_price > price:
        raise HTTPException(status_code=422, detail="Sale price cannot exceed regular price")
    minimum = data.get("min_order_quantity", product.min_order_quantity if product else 1)
    maximum = data.get("max_order_quantity", product.max_order_quantity if product else None)
    if maximum is not None and maximum < minimum:
        raise HTTPException(status_code=422, detail="Maximum order quantity must be at least the minimum")


def ensure_unique_product_values(
    db: Session,
    company_id: int,
    data: dict,
    product_id: int | None = None,
) -> None:
    for field in ("sku", "slug"):
        value = data.get(field)
        if not value:
            continue
        query = db.query(Product).filter(
            Product.company_id == company_id,
            getattr(Product, field) == value,
        )
        if product_id is not None:
            query = query.filter(Product.id != product_id)
        if query.first():
            raise HTTPException(status_code=409, detail=f"Product {field.upper()} already exists")


def save_image(file: UploadFile, directory: Path, max_bytes: int = 5 * 1024 * 1024) -> str:
    content = file.file.read()
    if len(content) > max_bytes:
        raise HTTPException(status_code=400, detail="Image must be 5 MB or smaller")
    try:
        image = Image.open(BytesIO(content))
        image.verify()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image file")
    image = Image.open(BytesIO(content))
    width, height = image.size
    if width < 100 or height < 100:
        raise HTTPException(status_code=400, detail="Image dimensions must be at least 100 x 100 pixels")
    if width > 4000 or height > 4000:
        raise HTTPException(status_code=400, detail="Image dimensions must not exceed 4000 x 4000 pixels")
    if image.format not in {"PNG", "JPEG", "WEBP"}:
        raise HTTPException(status_code=400, detail="Only PNG, JPG, JPEG, and WebP images are allowed")
    image_format = "jpg" if image.format == "JPEG" else image.format.lower()
    filename = f"{uuid.uuid4().hex}.{image_format}"
    path = directory / filename
    path.write_bytes(content)
    return f"/uploads/{directory.name}/{filename}"


def remove_file(file_path: str | None) -> None:
    if not file_path:
        return
    base = Path(file_path).name
    for directory in (COMPANY_LOGO_DIR, PRODUCT_IMAGE_DIR, BRAND_ASSET_DIR):
        path = directory / base
        if path.exists():
            path.unlink()


@router.post("/company/", status_code=201, response_model=CompanyResponse)
def create_company(payload: CompanyPayload, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    existing = db.query(Company).filter(Company.user_id == user.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="Company profile already exists")
    data = payload.model_dump(exclude_unset=True)
    if data.get("website") is not None:
        data["website"] = str(data["website"])
    if data.get("business_email") is not None:
        data["business_email"] = str(data["business_email"])
    company = Company(user_id=user.id, **data)
    db.add(company)
    db.commit()
    db.refresh(company)
    return company


@router.get("/company/me", response_model=CompanyResponse)
def get_my_company(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return get_company(db, user.id)


@router.put("/company/me", response_model=CompanyResponse)
def update_company(payload: CompanyPayload, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("website") is not None:
        data["website"] = str(data["website"])
    if data.get("business_email") is not None:
        data["business_email"] = str(data["business_email"])
    for field, value in data.items():
        setattr(company, field, value)
    company.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(company)
    return company


@router.delete("/company/me")
def delete_company(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    has_campaigns = bool(db.query(Campaign.id).filter(Campaign.company_id == company.id).first())
    detach_deleted_company(db, company, user.id)
    for product in company.products:
        detach_deleted_product(db, product, user.id)
        if not has_campaigns:
            for image in product.images:
                remove_file(image.image_path)
            remove_file(product.main_image)
    if not has_campaigns:
        remove_file(company.company_logo)
    for asset in company.brand_assets:
        remove_file(asset.file_path)
    db.delete(company)
    db.commit()
    return {"message": "Company profile deleted"}


@router.post("/company/me/logo", response_model=CompanyResponse)
async def upload_company_logo(file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    path = save_image(file, COMPANY_LOGO_DIR)
    remove_file(company.company_logo)
    company.company_logo = path
    db.commit()
    db.refresh(company)
    return company


@router.delete("/company/me/logo", response_model=CompanyResponse)
def remove_company_logo(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    remove_file(company.company_logo)
    company.company_logo = None
    db.commit()
    db.refresh(company)
    return company


@router.get("/company/me/completion")
def company_completion(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    identity = bool(company.company_name and company.brand_name and company.company_logo)
    description = bool(company.short_description or company.biography or company.mission)
    industry = bool(company.primary_industry and company.business_niche)
    location = bool(company.is_online_business or (company.country and company.city))
    audience = bool(company.target_customer_type or company.target_age_groups or company.customer_interests)
    products = bool(db.query(Product).filter(Product.company_id == company.id).first())
    brand = bool(company.brand_colors or company.brand_personality or company.brand_tone)
    score = (20 if identity else 10) + (15 if description else 0) + (15 if industry else 0)
    score += (10 if location else 0) + (15 if audience else 0) + (15 if products else 0) + (10 if brand else 0)
    return {
        "completion": min(score, 100),
        "sections": {
            "identity": identity,
            "description": description,
            "industry": industry,
            "location": location,
            "audience": audience,
            "products": products,
            "brand": brand,
        },
    }


@router.post("/company/me/products", status_code=201, response_model=ProductResponse)
def create_product(payload: ProductPayload, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    data = payload.model_dump(exclude_unset=True)
    if not data.get("category"):
        raise HTTPException(status_code=422, detail="Product category is required")
    data["brand_name"] = data.get("brand_name") or company.brand_name
    data["slug"] = unique_product_slug(db, company.id, data.get("slug") or data["product_name"])
    if data.get("purchase_url") is not None:
        data["purchase_url"] = str(data["purchase_url"])
    ensure_unique_product_values(db, company.id, data)
    validate_product_data(data)
    product = Product(company_id=company.id, **data)
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Product SKU or slug already exists")
    db.refresh(product)
    return product


def company_product_query(
    db: Session,
    company_id: int,
    q: str | None,
    category: str | None,
    product_status: str | None,
    stock_status: str | None,
):
    query = db.query(Product).filter(Product.company_id == company_id)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.filter(or_(
            Product.product_name.ilike(pattern),
            Product.sku.ilike(pattern),
            Product.category.ilike(pattern),
            Product.brand_name.ilike(pattern),
            Product.short_description.ilike(pattern),
            Product.description.ilike(pattern),
        ))
    if category:
        query = query.filter(Product.category == category)
    if product_status:
        query = query.filter(Product.product_status == product_status)
    if stock_status:
        query = query.filter(Product.stock_status == stock_status)
    return query


def query_company_products(
    db: Session,
    company_id: int,
    q: str | None,
    category: str | None,
    product_status: str | None,
    stock_status: str | None,
    sort: str,
    offset: int,
    limit: int,
) -> list[Product]:
    sort_options = {
        "updated_desc": Product.updated_at.desc(),
        "created_desc": Product.created_at.desc(),
        "created_asc": Product.created_at.asc(),
        "name_asc": Product.product_name.asc(),
        "name_desc": Product.product_name.desc(),
        "price_asc": Product.price.asc(),
        "price_desc": Product.price.desc(),
    }
    query = company_product_query(db, company_id, q, category, product_status, stock_status)
    return query.order_by(sort_options[sort]).offset(offset).limit(limit).all()


@router.get("/company/me/products", response_model=list[ProductResponse])
def list_products(
    q: str | None = None,
    category: str | None = None,
    product_status: Literal["Active", "Draft", "Archived"] | None = None,
    stock_status: Literal["In Stock", "Low Stock", "Out of Stock", "Made to Order", "Preorder"] | None = None,
    sort: Literal["updated_desc", "created_desc", "created_asc", "name_asc", "name_desc", "price_asc", "price_desc"] = "updated_desc",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=24, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    company = get_company(db, user.id)
    return query_company_products(db, company.id, q, category, product_status, stock_status, sort, offset, limit)


@router.get("/company/me/products/search", response_model=list[ProductResponse])
def search_products(
    q: str = Query(min_length=1),
    category: str | None = None,
    product_status: Literal["Active", "Draft", "Archived"] | None = None,
    stock_status: Literal["In Stock", "Low Stock", "Out of Stock", "Made to Order", "Preorder"] | None = None,
    sort: Literal["updated_desc", "created_desc", "created_asc", "name_asc", "name_desc", "price_asc", "price_desc"] = "updated_desc",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=24, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    company = get_company(db, user.id)
    return query_company_products(db, company.id, q, category, product_status, stock_status, sort, offset, limit)


@router.get("/company/me/products/count")
def count_products(
    q: str | None = None,
    category: str | None = None,
    product_status: Literal["Active", "Draft", "Archived"] | None = None,
    stock_status: Literal["In Stock", "Low Stock", "Out of Stock", "Made to Order", "Preorder"] | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    company = get_company(db, user.id)
    total = company_product_query(db, company.id, q, category, product_status, stock_status).count()
    return {"total": total}


@router.get("/company/me/products/categories")
def product_categories(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    categories = db.query(Product.category).filter(
        Product.company_id == company.id,
        Product.category.is_not(None),
        Product.category != "",
    ).distinct().order_by(Product.category.asc()).all()
    return {"categories": [category for (category,) in categories]}


@router.get("/company/me/products/stats")
def product_statistics(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    company_products = db.query(Product).filter(Product.company_id == company.id)
    total = company_products.count()
    active = company_products.filter(Product.product_status == "Active").count()
    drafts = company_products.filter(Product.product_status == "Draft").count()
    out_of_stock = company_products.filter(or_(
        Product.stock_status == "Out of Stock",
        Product.availability_status == "Out of Stock",
    )).count()
    categories = db.query(func.count(func.distinct(Product.category))).filter(
        Product.company_id == company.id,
        Product.category.is_not(None),
        Product.category != "",
    ).scalar() or 0
    return {
        "total_products": total,
        "active_products": active,
        "draft_products": drafts,
        "out_of_stock_products": out_of_stock,
        "total_categories": categories,
    }


@router.get("/company/me/products/{product_id}", response_model=ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    return get_owned_product(db, company.id, product_id)


@router.get("/company/me/products/{product_id}/campaign-context")
def get_product_campaign_context(product_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    return build_campaign_product_context(product, company)


def save_product_update(db: Session, company_id: int, product: Product, data: dict) -> Product:
    if data.get("purchase_url") is not None:
        data["purchase_url"] = str(data["purchase_url"])
    if "slug" in data and not data["slug"]:
        data["slug"] = unique_product_slug(db, company_id, data.get("product_name") or product.product_name, product.id)
    ensure_unique_product_values(db, company_id, data, product.id)
    validate_product_data(data, product)
    for field, value in data.items():
        setattr(product, field, value)
    product.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Product SKU or slug already exists")
    db.refresh(product)
    return product


@router.put("/company/me/products/{product_id}", response_model=ProductResponse)
def update_product(product_id: int, payload: ProductPayload, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    data = payload.model_dump(exclude_unset=True)
    if "brand_name" in data and not data["brand_name"]:
        data["brand_name"] = company.brand_name
    return save_product_update(db, company.id, product, data)


@router.patch("/company/me/products/{product_id}", response_model=ProductResponse)
def patch_product(product_id: int, changes: dict, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    allowed_fields = set(ProductPayload.model_fields)
    unknown_fields = set(changes) - allowed_fields
    if unknown_fields:
        raise HTTPException(status_code=422, detail=f"Unknown product fields: {', '.join(sorted(unknown_fields))}")
    existing = {field: getattr(product, field) for field in allowed_fields}
    validated = ProductPayload.model_validate({**existing, **changes})
    data = validated.model_dump()
    if "brand_name" in changes and not data["brand_name"]:
        data["brand_name"] = company.brand_name
    return save_product_update(db, company.id, product, data)


@router.post("/company/me/products/{product_id}/duplicate", status_code=201, response_model=ProductResponse)
def duplicate_product(product_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    data = {field: getattr(product, field) for field in ProductPayload.model_fields}
    data["product_name"] = f"{product.product_name} Copy"
    data["slug"] = unique_product_slug(db, company.id, data["product_name"])
    data["sku"] = None
    data["product_status"] = "Draft"
    duplicate = Product(company_id=company.id, **data)
    copied_files: list[Path] = []
    try:
        db.add(duplicate)
        db.flush()
        for image in product.images:
            source = PRODUCT_IMAGE_DIR / Path(image.image_path).name
            if not source.is_file():
                raise HTTPException(status_code=409, detail="A product image is missing and cannot be duplicated")
            copy_name = f"{uuid.uuid4().hex}{source.suffix}"
            copy_path = PRODUCT_IMAGE_DIR / copy_name
            shutil.copy2(source, copy_path)
            copied_files.append(copy_path)
            copied_url = f"/uploads/{PRODUCT_IMAGE_DIR.name}/{copy_name}"
            db.add(ProductImage(
                product_id=duplicate.id,
                image_path=copied_url,
                image_type=image.image_type,
                is_primary=image.is_primary,
                display_order=image.display_order,
            ))
            if product.main_image == image.image_path:
                duplicate.main_image = copied_url
        db.commit()
    except HTTPException:
        db.rollback()
        for copied_file in copied_files:
            copied_file.unlink(missing_ok=True)
        raise
    except OSError as exc:
        db.rollback()
        for copied_file in copied_files:
            copied_file.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail="Could not copy product images") from exc
    except IntegrityError:
        db.rollback()
        for copied_file in copied_files:
            copied_file.unlink(missing_ok=True)
        raise HTTPException(status_code=409, detail="Could not duplicate product because its SKU or slug conflicts")
    db.refresh(duplicate)
    return duplicate


@router.delete("/company/me/products/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    has_campaigns = bool(db.query(CampaignProduct.id).filter(CampaignProduct.product_id == product.id).first())
    detach_deleted_product(db, product, user.id)
    if not has_campaigns:
        for image in product.images:
            remove_file(image.image_path)
        remove_file(product.main_image)
    db.delete(product)
    db.commit()
    return {"message": "Product deleted"}


@router.post("/company/me/products/{product_id}/images")
async def upload_product_images(
    product_id: int,
    files: list[UploadFile] = File(...),
    image_type: Literal["main", "gallery", "packaging", "lifestyle", "demonstration"] = "gallery",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    uploaded = []
    if image_type == "main":
        for existing in product.images:
            if existing.image_type == "main":
                existing.image_type = "gallery"
                existing.is_primary = False
    for index, file in enumerate(files):
        path = save_image(file, PRODUCT_IMAGE_DIR)
        image = ProductImage(
            product_id=product.id,
            image_path=path,
            image_type=image_type,
            is_primary=(image_type == "main" and index == 0) or (index == 0 and not product.images),
            display_order=len(product.images) + index,
        )
        db.add(image)
        uploaded.append(image)
    if image_type == "main" and uploaded:
        product.main_image = uploaded[0].image_path
    elif not product.main_image and uploaded:
        product.main_image = uploaded[0].image_path
    db.commit()
    for image in uploaded:
        db.refresh(image)
    return [{"id": image.id, "image_path": image.image_path, "is_primary": image.is_primary, "display_order": image.display_order} for image in uploaded]


@router.delete("/company/me/products/{product_id}/images/{image_id}")
def delete_product_image(product_id: int, image_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    product = get_owned_product(db, company.id, product_id)
    image = db.query(ProductImage).filter(ProductImage.id == image_id, ProductImage.product_id == product.id).first()
    if not image:
        raise HTTPException(status_code=404, detail="Product image not found")
    remove_file(image.image_path)
    if product.main_image == image.image_path:
        replacement = db.query(ProductImage).filter(
            ProductImage.product_id == product.id,
            ProductImage.id != image.id,
        ).order_by(ProductImage.is_primary.desc(), ProductImage.display_order.asc()).first()
        product.main_image = replacement.image_path if replacement else None
        if replacement:
            replacement.is_primary = True
            replacement.image_type = "main"
    db.delete(image)
    db.commit()
    return {"message": "Product image deleted"}


@router.post("/company/me/brand-assets", response_model=BrandAssetResponse)
async def upload_brand_asset(asset_name: str, asset_type: Literal["logo", "alternative_logo", "banner", "guidelines", "image"], file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Brand asset must be 10 MB or smaller")
    if asset_type == "guidelines" and file.filename and not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Brand guidelines must be a PDF")
    if asset_type == "guidelines" and not content.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Invalid PDF brand guidelines file")
    if asset_type != "guidelines":
        try:
            from io import BytesIO
            Image.open(BytesIO(content)).verify()
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid brand asset image")
    filename = f"{uuid.uuid4().hex}-{Path(file.filename or 'asset').name}"
    filename = filename.replace(" ", "_")
    path = BRAND_ASSET_DIR / filename
    path.write_bytes(content)
    relative = f"/uploads/{BRAND_ASSET_DIR.name}/{filename}"
    asset = BrandAsset(company_id=company.id, asset_name=asset_name, asset_type=asset_type, file_path=relative)
    db.add(asset)
    if asset_type == "guidelines":
        company.brand_guidelines = relative
    db.commit()
    db.refresh(asset)
    return asset


@router.get("/company/me/brand-assets", response_model=list[BrandAssetResponse])
def list_brand_assets(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    return db.query(BrandAsset).filter(BrandAsset.company_id == company.id).order_by(BrandAsset.created_at.desc()).all()


@router.delete("/company/me/brand-assets/{asset_id}")
def delete_brand_asset(asset_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    company = get_company(db, user.id)
    asset = db.query(BrandAsset).filter(BrandAsset.id == asset_id, BrandAsset.company_id == company.id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Brand asset not found")
    remove_file(asset.file_path)
    if company.brand_guidelines == asset.file_path:
        company.brand_guidelines = None
    db.delete(asset)
    db.commit()
    return {"message": "Brand asset deleted"}

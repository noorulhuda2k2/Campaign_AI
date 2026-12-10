from .models import Company, Product


def build_campaign_product_context(product: Product, company: Company) -> dict:
    image_paths = [image.image_path for image in sorted(product.images, key=lambda item: item.display_order)]
    if product.main_image and product.main_image not in image_paths:
        image_paths.insert(0, product.main_image)
    return {
        "product": {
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
            "images": image_paths,
            "features": product.features or [],
            "benefits": product.benefits or [],
            "unique_selling_proposition": product.marketing_information.get("usp"),
            "pricing": {
                "regular_price": product.price,
                "sale_price": product.discounted_price,
                "currency": product.currency,
            },
            "target_audience": product.marketing_information.get("target_audience", []),
            "marketing_message": product.marketing_information.get("main_marketing_message"),
            "specifications": product.specifications or {},
        },
        "brand": {
            "company_name": company.company_name,
            "company_logo": company.company_logo,
            "brand_name": product.brand_name or company.brand_name,
            "industry": company.primary_industry,
            "business_niche": company.business_niche,
            "website": company.website,
            "brand_colors": company.brand_colors or {},
            "brand_personality": company.brand_personality or [],
            "brand_tone": company.brand_tone or [],
        },
    }

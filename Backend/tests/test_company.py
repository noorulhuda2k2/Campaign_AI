from io import BytesIO
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image

from Backend.app.main import app

client = TestClient(app)


def test_company_and_product_crud():
    email = f"company-workflow-{uuid4().hex}@example.com"
    signup = client.post("/api/v1/auth/signup", json={
        "full_name": "Company Owner",
        "email": email,
        "password": "Password123",
        "confirm_password": "Password123",
        "accept_terms": True,
    })
    assert signup.status_code == 201

    login = client.post("/api/v1/auth/login", json={
        "email": email,
        "password": "Password123",
        "remember_me": False,
    })
    assert login.status_code == 200

    company = client.post("/api/v1/company/", json={
        "company_name": "Campaign Test Ltd",
        "brand_name": "Campaign Test",
        "primary_industry": "Technology and Electronics",
        "business_niche": "Marketing software",
        "is_online_business": True,
        "target_customer_type": "Businesses",
        "target_age_groups": ["25–34", "35–44"],
        "target_gender": "All Genders",
        "target_locations": ["United States", "Global Audience"],
        "customer_interests": ["Technology", "Custom hobby"],
    })
    assert company.status_code == 201

    retrieved = client.get("/api/v1/company/me")
    assert retrieved.status_code == 200
    assert retrieved.json()["company_name"] == "Campaign Test Ltd"
    assert retrieved.json()["target_age_groups"] == ["25–34", "35–44"]
    assert retrieved.json()["customer_interests"] == ["Technology", "Custom hobby"]

    updated_company = client.put("/api/v1/company/me", json={
        "company_name": "Campaign Test Ltd",
        "target_age_groups": ["All Ages"],
        "target_gender": "Other",
        "target_locations": ["Global Audience", "Northern Region"],
        "customer_interests": ["Education", "Custom interest"],
    })
    assert updated_company.status_code == 200
    assert updated_company.json()["target_locations"] == ["Global Audience", "Northern Region"]
    assert updated_company.json()["customer_interests"] == ["Education", "Custom interest"]

    product = client.post("/api/v1/company/me/products", json={
        "product_name": "AI Campaign Suite",
        "category": "Software",
        "product_type": "Subscription",
        "price": 49.99,
        "currency": "USD",
        "features": ["Campaign planning"],
        "benefits": ["Faster campaign creation"],
        "availability_status": "Available",
    })
    assert product.status_code == 201
    product_id = product.json()["id"]

    updated = client.put(f"/api/v1/company/me/products/{product_id}", json={
        "product_name": "AI Campaign Suite Pro",
        "price": 59.99,
    })
    assert updated.status_code == 200
    assert updated.json()["product_name"] == "AI Campaign Suite Pro"

    deleted = client.delete(f"/api/v1/company/me/products/{product_id}")
    assert deleted.status_code == 200

    completion = client.get("/api/v1/company/me/completion")
    assert completion.status_code == 200
    assert completion.json()["completion"] >= 0
    assert client.delete("/api/v1/company/me").status_code == 200
    assert client.request("DELETE", "/api/v1/settings/account", json={"password": "Password123"}).status_code == 200


def test_company_requires_authentication():
    anonymous = TestClient(app)
    response = anonymous.get("/api/v1/company/me")
    assert response.status_code == 401


def test_product_catalog_filters_media_and_campaign_context():
    email = f"product-module-{uuid4().hex}@example.com"
    password = "Password123"
    owner = TestClient(app)
    signup = owner.post("/api/v1/auth/signup", json={
        "full_name": "Product Owner",
        "email": email,
        "password": password,
        "confirm_password": password,
        "accept_terms": True,
    })
    assert signup.status_code == 201
    login = owner.post("/api/v1/auth/login", json={"email": email, "password": password, "remember_me": False})
    assert login.status_code == 200
    company = owner.post("/api/v1/company/", json={
        "company_name": "Product Module Test",
        "brand_name": "Bright Botanics",
        "primary_industry": "Beauty and Cosmetics",
        "business_niche": "Skincare",
        "brand_tone": ["Confident", "Friendly"],
    })
    assert company.status_code == 201

    missing_category = owner.post("/api/v1/company/me/products", json={"product_name": "Missing Category"})
    assert missing_category.status_code == 422
    invalid_price = owner.post("/api/v1/company/me/products", json={
        "product_name": "Invalid Sale",
        "category": "Skincare",
        "price": 10,
        "discounted_price": 12,
    })
    assert invalid_price.status_code == 422
    invalid_stock = owner.post("/api/v1/company/me/products", json={
        "product_name": "Invalid Stock",
        "category": "Skincare",
        "stock_quantity": -1,
    })
    assert invalid_stock.status_code == 422

    created = owner.post("/api/v1/company/me/products", json={
        "product_name": "Daily Glow Serum",
        "sku": "SERUM-001",
        "category": "Skincare",
        "subcategory": "Serums",
        "product_type": "Serum",
        "target_market": "Wellness-conscious consumers",
        "product_positioning": "Accessible prestige",
        "short_description": "Lightweight daily serum",
        "description": "A botanical hydration serum.",
        "price": 30,
        "discounted_price": 25,
        "currency": "USD",
        "stock_quantity": 20,
        "stock_status": "In Stock",
        "features": ["Lightweight"],
        "benefits": ["Hydration"],
        "marketing_information": {
            "usp": "Daily hydration",
            "target_audience": ["Dry skin"],
            "main_marketing_message": "Glow every day",
        },
        "specifications": {"size": "30 ml"},
        "skincare_information": {"active_ingredients": ["Hyaluronic acid"]},
    })
    assert created.status_code == 201
    product = created.json()
    product_id = product["id"]
    assert product["slug"] == "daily-glow-serum"
    assert product["brand_name"] == "Bright Botanics"
    assert product["product_type"] == "Serum"
    assert product["target_market"] == "Wellness-conscious consumers"
    assert product["product_positioning"] == "Accessible prestige"

    duplicate_sku = owner.post("/api/v1/company/me/products", json={
        "product_name": "Another Serum",
        "category": "Skincare",
        "sku": "SERUM-001",
    })
    assert duplicate_sku.status_code == 409

    patched = owner.patch(f"/api/v1/company/me/products/{product_id}", json={"stock_quantity": 4})
    assert patched.status_code == 200
    assert patched.json()["stock_quantity"] == 4
    assert patched.json()["target_market"] == "Wellness-conscious consumers"
    assert patched.json()["marketing_information"]["usp"] == "Daily hydration"
    invalid_patch = owner.patch(f"/api/v1/company/me/products/{product_id}", json={"discounted_price": 40})
    assert invalid_patch.status_code == 422

    listed = owner.get("/api/v1/company/me/products", params={
        "q": "glow", "category": "Skincare", "product_status": "Active", "limit": 1,
    })
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()] == [product_id]
    assert owner.get("/api/v1/company/me/products/count", params={"q": "glow", "category": "Skincare"}).json()["total"] == 1
    search = owner.get("/api/v1/company/me/products/search", params={"q": "SERUM-001"})
    assert search.status_code == 200
    assert [item["id"] for item in search.json()] == [product_id]
    categories = owner.get("/api/v1/company/me/products/categories")
    assert categories.json()["categories"] == ["Skincare"]
    stats = owner.get("/api/v1/company/me/products/stats")
    assert stats.json() == {
        "total_products": 1,
        "active_products": 1,
        "draft_products": 0,
        "out_of_stock_products": 0,
        "total_categories": 1,
    }

    image = BytesIO()
    Image.new("RGB", (100, 100), color="purple").save(image, format="PNG")
    main_upload = owner.post(
        f"/api/v1/company/me/products/{product_id}/images?image_type=main",
        files={"files": ("serum.png", image.getvalue(), "image/png")},
    )
    assert main_upload.status_code == 200
    main_image_path = main_upload.json()[0]["image_path"]
    gallery_upload = owner.post(
        f"/api/v1/company/me/products/{product_id}/images?image_type=gallery",
        files={"files": ("serum-gallery.png", image.getvalue(), "image/png")},
    )
    assert gallery_upload.status_code == 200
    campaign_context = owner.get(f"/api/v1/company/me/products/{product_id}/campaign-context")
    assert campaign_context.status_code == 200
    assert campaign_context.json()["product"]["images"]
    assert campaign_context.json()["product"]["unique_selling_proposition"] == "Daily hydration"
    assert campaign_context.json()["product"]["target_market"] == "Wellness-conscious consumers"
    assert campaign_context.json()["product"]["product_positioning"] == "Accessible prestige"
    assert campaign_context.json()["brand"]["company_name"] == "Product Module Test"

    duplicate = owner.post(f"/api/v1/company/me/products/{product_id}/duplicate")
    assert duplicate.status_code == 201
    duplicate_product = duplicate.json()
    assert duplicate_product["product_status"] == "Draft"
    assert duplicate_product["images"][0]["image_path"] != main_image_path
    copied_image = owner.get(duplicate_product["main_image"])
    assert copied_image.status_code == 200

    other_email = f"other-company-{uuid4().hex}@example.com"
    other = TestClient(app)
    other_signup = other.post("/api/v1/auth/signup", json={
        "full_name": "Other Owner",
        "email": other_email,
        "password": password,
        "confirm_password": password,
        "accept_terms": True,
    })
    assert other_signup.status_code == 201
    assert other.post("/api/v1/auth/login", json={"email": other_email, "password": password}).status_code == 200
    assert other.post("/api/v1/company/", json={"company_name": "Other Company"}).status_code == 201
    assert other.get(f"/api/v1/company/me/products/{product_id}").status_code == 404

    assert owner.delete(f"/api/v1/company/me/products/{product_id}").status_code == 200
    assert owner.get(duplicate_product["main_image"]).status_code == 200
    assert owner.delete(f"/api/v1/company/me/products/{duplicate_product['id']}").status_code == 200
    assert owner.get("/api/v1/company/me/products/stats").json()["total_products"] == 0
    assert owner.delete("/api/v1/company/me").status_code == 200
    assert owner.request("DELETE", "/api/v1/settings/account", json={"password": password}).status_code == 200
    assert other.delete("/api/v1/company/me").status_code == 200
    assert other.request("DELETE", "/api/v1/settings/account", json={"password": password}).status_code == 200


def test_company_logo_upload_is_persisted_and_served():
    email = f"company-logo-{uuid4().hex}@example.com"
    signup = client.post("/api/v1/auth/signup", json={
        "full_name": "Logo Owner",
        "email": email,
        "password": "Password123",
        "confirm_password": "Password123",
        "accept_terms": True,
    })
    assert signup.status_code == 201

    login = client.post("/api/v1/auth/login", json={
        "email": email,
        "password": "Password123",
        "remember_me": False,
    })
    assert login.status_code == 200
    company = client.post("/api/v1/company/", json={"company_name": "Logo Test Ltd"})
    assert company.status_code == 201

    image = BytesIO()
    Image.new("RGB", (100, 100), color="blue").save(image, format="PNG")
    uploaded = client.post(
        "/api/v1/company/me/logo",
        files={"file": ("company-logo.png", image.getvalue(), "image/png")},
    )
    assert uploaded.status_code == 200
    logo_path = uploaded.json()["company_logo"]
    assert logo_path.startswith("/uploads/company_logos/")

    retrieved = client.get("/api/v1/company/me")
    assert retrieved.status_code == 200
    assert retrieved.json()["company_logo"] == logo_path

    served_image = client.get(logo_path)
    assert served_image.status_code == 200
    assert served_image.content == image.getvalue()

    removed = client.delete("/api/v1/company/me/logo")
    assert removed.status_code == 200
    assert removed.json()["company_logo"] is None

    deleted_company = client.delete("/api/v1/company/me")
    assert deleted_company.status_code == 200
    deleted_user = client.request("DELETE", "/api/v1/settings/account", json={"password": "Password123"})
    assert deleted_user.status_code == 200

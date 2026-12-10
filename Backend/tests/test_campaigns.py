import json
import zipfile
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image

from Backend.app.campaign_service import (
    GeneratedAsset,
    GenerationResult,
    process_generation_job,
)
from Backend.app.database import SessionLocal
from Backend.app.main import app
from Backend.app.models import (
    Campaign,
    CampaignDownload,
    CampaignGenerationJob,
)


def create_account(email: str, company_name: str) -> TestClient:
    client = TestClient(app)
    password = "Password123"
    signup = client.post("/api/v1/auth/signup", json={
        "full_name": "Campaign Owner",
        "email": email,
        "password": password,
        "confirm_password": password,
        "accept_terms": True,
    })
    assert signup.status_code == 201
    assert client.post("/api/v1/auth/login", json={"email": email, "password": password}).status_code == 200
    assert client.post("/api/v1/company/", json={
        "company_name": company_name,
        "brand_name": f"{company_name} Brand",
        "primary_industry": "Retail",
        "mission": "Make useful products",
        "brand_tone": ["Friendly"],
    }).status_code == 201
    return client


def create_product(client: TestClient, name: str) -> int:
    response = client.post("/api/v1/company/me/products", json={
        "product_name": name,
        "category": "Accessories",
        "product_type": "Accessory",
        "target_market": "Outdoor enthusiasts",
        "product_positioning": "Durable premium",
        "description": f"Description for {name}",
        "price": 25,
        "currency": "USD",
        "features": ["Durable"],
    })
    assert response.status_code == 201
    return response.json()["id"]


def test_campaign_crud_relationships_history_generation_and_export():
    suffix = uuid4().hex
    owner = create_account(f"campaign-{suffix}@example.com", f"Campaign Company {suffix}")
    other = create_account(f"other-campaign-{suffix}@example.com", f"Other Company {suffix}")
    password = "Password123"
    company = owner.get("/api/v1/company/me").json()
    first_id = create_product(owner, "Campaign Product One")
    second_id = create_product(owner, "Campaign Product Two")
    foreign_id = create_product(other, "Foreign Campaign Product")
    download_path = None

    try:
        single = owner.post("/api/v1/campaigns", json={
            "company_id": company["id"],
            "campaign_name": "One Product Launch",
            "campaign_type": "single_product",
            "campaign_status": "ready",
            "product_ids": [first_id],
            "campaign_objective": "Product Launch",
            "campaign_theme": "Botanical product launch",
            "advertising_platforms": ["Instagram", "Facebook"],
            "target_audience": {
                "description": "Outdoor enthusiasts",
                "age_group": "25–34",
                "interests": ["Fitness & Health", "Trail runners"],
            },
            "creative_settings": {
                "visual_style": "Cinematic",
                "design_layout": "Custom editorial layout",
                "variations": 3,
                "poster_preset": "instagram_portrait",
                "poster_width": 1080,
                "poster_height": 1350,
            },
            "strategy_settings": {
                "campaign_type": "Organic",
                "marketing_framework": "Storytelling",
            },
        })
        assert single.status_code == 201, single.text
        single_data = single.json()
        single_id = single_data["id"]
        assert [item["product_id"] for item in single_data["products"]] == [first_id]
        assert single_data["products"][0]["product_snapshot"]["name"] == "Campaign Product One"
        assert single_data["products"][0]["product_snapshot"]["target_market"] == "Outdoor enthusiasts"
        assert single_data["target_audience"]["interests"] == ["Fitness & Health", "Trail runners"]
        assert single_data["creative_settings"]["design_layout"] == "Custom editorial layout"
        assert single_data["creative_settings"]["poster_preset"] == "instagram_portrait"
        assert single_data["creative_settings"]["poster_width"] == 1080
        assert single_data["strategy_settings"]["marketing_framework"] == "Storytelling"

        assert owner.post("/api/v1/campaigns", json={
            "company_id": company["id"],
            "campaign_name": "Invalid Single",
            "campaign_type": "single_product",
            "campaign_status": "draft",
            "product_ids": [first_id, second_id],
        }).status_code == 422
        invalid_dimensions = owner.post("/api/v1/campaigns", json={
            "company_id": company["id"],
            "campaign_name": "Invalid Poster Dimensions",
            "campaign_type": "single_product",
            "campaign_status": "draft",
            "creative_settings": {
                "poster_preset": "custom",
                "poster_width": 4001,
                "poster_height": 1200,
            },
        })
        assert invalid_dimensions.status_code == 422

        multi = owner.post("/api/v1/campaigns", json={
            "company_id": company["id"],
            "campaign_name": "Summer Collection",
            "campaign_type": "multi_product",
            "campaign_status": "ready",
            "product_ids": [first_id, second_id],
            "strategy_settings": {
                "grouping_strategy": "Complementary Products",
                "cross_selling_message": "Complete the set",
            },
        })
        assert multi.status_code == 201, multi.text
        multi_id = multi.json()["id"]
        assert [item["product_id"] for item in multi.json()["products"]] == [first_id, second_id]

        foreign_product = owner.post("/api/v1/campaigns", json={
            "company_id": company["id"],
            "campaign_name": "Foreign Product Campaign",
            "campaign_type": "single_product",
            "campaign_status": "ready",
            "product_ids": [foreign_id],
        })
        assert foreign_product.status_code == 422
        assert owner.patch(f"/api/v1/campaigns/{multi_id}", json={
            "product_ids": [first_id, foreign_id],
        }).status_code == 422

        updated = owner.patch(f"/api/v1/campaigns/{single_id}", json={
            "campaign_name": "One Product Launch Updated",
            "campaign_theme": "Custom spring launch",
            "budget": 450,
            "target_audience": {"age_group": "35–44", "interests": ["Custom audience"]},
            "advertising_platforms": ["Instagram", "Both Instagram & Facebook"],
            "creative_settings": {
                "visual_style": "Custom botanical collage",
                "variations": 5,
                "poster_preset": "custom",
                "poster_width": 800,
                "poster_height": 1200,
                "poster_dimensions": "Custom Dimensions",
            },
            "strategy_settings": {"campaign_type": "Seasonal Promotion", "marketing_framework": "PAS"},
        })
        assert updated.status_code == 200
        assert updated.json()["version_number"] == 2
        assert updated.json()["budget"] == 450
        assert updated.json()["target_audience"]["interests"] == ["Custom audience"]
        assert updated.json()["advertising_platforms"] == ["Instagram", "Both Instagram & Facebook"]
        assert updated.json()["creative_settings"]["visual_style"] == "Custom botanical collage"
        assert updated.json()["creative_settings"]["poster_width"] == 800
        assert updated.json()["creative_settings"]["poster_height"] == 1200
        assert updated.json()["strategy_settings"]["campaign_type"] == "Seasonal Promotion"
        reloaded = owner.get(f"/api/v1/campaigns/{single_id}")
        assert reloaded.status_code == 200
        assert reloaded.json()["campaign_theme"] == "Custom spring launch"
        assert reloaded.json()["creative_settings"]["variations"] == 5
        assert reloaded.json()["creative_settings"]["poster_preset"] == "custom"
        versions = owner.get(f"/api/v1/campaigns/{single_id}/versions")
        assert versions.status_code == 200
        assert [item["version_number"] for item in versions.json()] == [2, 1]

        restored = owner.post(f"/api/v1/campaigns/{single_id}/versions/1/restore")
        assert restored.status_code == 200
        assert restored.json()["campaign_name"] == "One Product Launch"
        assert restored.json()["version_number"] == 3
        configured = owner.patch(f"/api/v1/campaigns/{single_id}", json={
            "creative_settings": {
                "poster_preset": "custom",
                "poster_width": 800,
                "poster_height": 1200,
            },
        })
        assert configured.status_code == 200

        duplicated = owner.post(f"/api/v1/campaigns/{multi_id}/duplicate")
        assert duplicated.status_code == 201
        assert duplicated.json()["campaign_status"] == "draft"
        assert [item["product_id"] for item in duplicated.json()["products"]] == [first_id, second_id]

        started = owner.post(f"/api/v1/campaigns/{single_id}/generate")
        assert started.status_code == 202
        job_id = started.json()["id"]
        job = owner.get(f"/api/v1/generation-jobs/{job_id}")
        assert job.status_code == 200
        assert job.json()["job_status"] == "failed"
        assert "No campaign generation provider is configured" in job.json()["error_message"]

        db = SessionLocal()
        try:
            campaign = db.query(Campaign).filter(Campaign.id == single_id).first()
            test_job = CampaignGenerationJob(
                campaign_id=campaign.id,
                generation_type="test_partial",
                job_status="pending",
                request_payload={},
            )
            campaign.campaign_status = "queued"
            db.add(test_job)
            db.commit()
            db.refresh(test_job)
            test_job_id = test_job.id
        finally:
            db.close()

        image_bytes = BytesIO()
        Image.new("RGB", (640, 640), color=(200, 30, 40)).save(image_bytes, format="PNG")

        class PartialProvider:
            def generate(self, context):
                assert context["product_ids"] == [first_id]
                assert context["poster_dimensions"] == {
                    "preset_id": "custom",
                    "width": 800,
                    "height": 1200,
                    "aspect_ratio": "800:1200",
                }
                return GenerationResult(
                    provider="test-provider",
                    model_name="test-model",
                    assets=[GeneratedAsset(
                        asset_type="marketing_copy",
                        asset_name="Campaign copy",
                        file_name="copy.txt",
                        content=b"Real generated copy from a test adapter.",
                        mime_type="text/plain",
                    ), GeneratedAsset(
                        asset_type="poster",
                        asset_name="Campaign poster",
                        file_name="poster.png",
                        content=image_bytes.getvalue(),
                        mime_type="image/png",
                        width=640,
                        height=640,
                    )],
                    errors=["Image provider unavailable"],
                )

        process_generation_job(test_job_id, PartialProvider())
        partial_job = owner.get(f"/api/v1/generation-jobs/{test_job_id}").json()
        assert partial_job["job_status"] == "partially_completed"
        assert owner.get(f"/api/v1/campaigns/{single_id}").json()["campaign_status"] == "partially_completed"
        assets = owner.get(f"/api/v1/campaigns/{single_id}/assets").json()
        assert len(assets) == 2
        copy_asset = next(item for item in assets if item["asset_type"] == "marketing_copy")
        asset_id = copy_asset["id"]
        asset_file = owner.get(f"/api/v1/campaign-assets/{asset_id}/file")
        assert asset_file.status_code == 200
        assert asset_file.content == b"Real generated copy from a test adapter."
        poster_asset = next(item for item in assets if item["asset_type"] == "poster")
        assert (poster_asset["width"], poster_asset["height"]) == (800, 1200)
        assert poster_asset["aspect_ratio"] == "800:1200"
        poster_response = owner.get(f"/api/v1/campaign-assets/{poster_asset['id']}/file")
        with Image.open(BytesIO(poster_response.content)) as generated_poster:
            assert generated_poster.size == (800, 1200)
        assert partial_job["response_metadata"]["poster_dimensions"]["requested"]["preset_id"] == "custom"
        assert partial_job["response_metadata"]["poster_dimensions"]["assets"][0]["actual_width"] == 800

        export = owner.post(f"/api/v1/campaigns/{single_id}/export")
        assert export.status_code == 201, export.text
        download_id = export.json()["id"]
        db = SessionLocal()
        try:
            download = db.query(CampaignDownload).filter(CampaignDownload.id == download_id).first()
            download_path = download.storage_key
        finally:
            db.close()
        archive_response = owner.get(export.json()["file_url"])
        assert archive_response.status_code == 200
        with zipfile.ZipFile(BytesIO(archive_response.content)) as archive:
            names = archive.namelist()
            assert "Campaign_Export/campaign_details.json" in names
            assert "Campaign_Export/manifest.json" in names
            assert "Campaign_Export/campaign_report.pdf" in names
            assert "Campaign_Export/marketing_strategy.pdf" in names
            assert "Campaign_Export/marketing_copy.txt" in names
            assert any(name.endswith("copy.txt") for name in names)
            manifest = json.loads(archive.read("Campaign_Export/manifest.json"))
            details = json.loads(archive.read("Campaign_Export/campaign_details.json"))
            assert manifest["poster_dimensions"]["width"] == 800
            assert details["poster_dimensions"]["height"] == 1200

        assert other.get(f"/api/v1/campaigns/{single_id}").status_code == 404
        assert other.get(f"/api/v1/campaign-assets/{asset_id}/file").status_code == 404
        stats = owner.get("/api/v1/campaigns/stats").json()
        assert stats["total_campaigns"] == 3
        assert stats["total_generated_assets"] == 2
        history = owner.get(f"/api/v1/campaigns/{single_id}/history")
        assert history.status_code == 200
        assert any(item["action_type"] == "generation_partially_completed" for item in history.json())

        assert owner.delete(f"/api/v1/company/me/products/{first_id}").status_code == 200
        retained_product = owner.get(f"/api/v1/campaigns/{single_id}").json()["products"][0]
        assert retained_product["product_id"] is None
        assert retained_product["product_snapshot"]["name"] == "Campaign Product One"
        updated_history = owner.get(f"/api/v1/campaigns/{single_id}/history").json()
        assert any(item["action_type"] == "product_removed" for item in updated_history)

        assert owner.delete(f"/api/v1/campaign-assets/{asset_id}").status_code == 200
        assert owner.get("/api/v1/campaigns").json()["total"] == 3
    finally:
        if download_path:
            Path(download_path).unlink(missing_ok=True)
        owner.request("DELETE", "/api/v1/settings/account", json={"password": password})
        other.request("DELETE", "/api/v1/settings/account", json={"password": password})

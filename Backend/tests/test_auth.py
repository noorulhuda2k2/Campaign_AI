from fastapi.testclient import TestClient

from Backend.app.main import app


client = TestClient(app)


def test_signup_login_profile_workflow():
    signup = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Test User",
            "email": "workflow@example.com",
            "password": "Password123",
            "confirm_password": "Password123",
            "accept_terms": True,
        },
    )
    assert signup.status_code in (201, 409)

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "workflow@example.com", "password": "Password123", "remember_me": False},
    )
    assert login.status_code == 200

    profile = client.get("/api/v1/auth/me")
    assert profile.status_code == 200
    assert profile.json()["email"] == "workflow@example.com"

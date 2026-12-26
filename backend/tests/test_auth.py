import unittest

from app import create_app
from services.auth import AuthenticationService
from services.errors import APIError
from werkzeug.security import check_password_hash


class MockUserRepository:
    def __init__(self):
        self.users = {}

    def register_user(self, *, username, email, password_hash):
        if email in self.users:
            raise APIError(409, "email_already_registered", "Email is already registered.")
        record = {
            "user_id": len(self.users) + 1,
            "username": username,
            "email": email,
            "password_hash": password_hash,
        }
        self.users[email] = record
        return record

    def find_user_by_email(self, email):
        return self.users.get(email)


class AuthenticationServiceTests(unittest.TestCase):
    def setUp(self):
        self.repository = MockUserRepository()
        self.service = AuthenticationService(self.repository)
        self.app = create_app()
        self.app.config.update(TESTING=True)
        self.app.extensions["database_service"] = self.repository
        self.client = self.app.test_client()

    def test_registration_stores_only_a_werkzeug_password_hash(self):
        user = self.service.register_user(
            username="Ada",
            email="ada@example.com",
            password="correct horse battery",
        )

        stored = self.repository.users["ada@example.com"]
        self.assertNotEqual(stored["password_hash"], "correct horse battery")
        self.assertTrue(
            check_password_hash(stored["password_hash"], "correct horse battery")
        )
        self.assertEqual(user, {
            "id": 1,
            "username": "Ada",
            "email": "ada@example.com",
        })
        self.assertNotIn("password_hash", user)

    def test_login_verifies_hash_and_returns_no_password_data(self):
        self.service.register_user(
            username="Ada",
            email="ada@example.com",
            password="correct horse battery",
        )

        user = self.service.login_user(
            email="ada@example.com",
            password="correct horse battery",
        )

        self.assertEqual(user["email"], "ada@example.com")
        self.assertNotIn("password_hash", user)

    def test_wrong_or_unknown_credentials_return_same_error(self):
        self.service.register_user(
            username="Ada",
            email="ada@example.com",
            password="correct horse battery",
        )
        for email, password in (
            ("ada@example.com", "incorrect password"),
            ("missing@example.com", "incorrect password"),
        ):
            with self.subTest(email=email):
                with self.assertRaises(APIError) as raised:
                    self.service.login_user(email=email, password=password)
                self.assertEqual(raised.exception.status_code, 401)
                self.assertEqual(raised.exception.code, "invalid_credentials")

    def test_auth_request_fields_are_validated_before_repository_access(self):
        requests = (
            ("/api/auth/register", {
                "username": "Ada",
                "email": "invalid",
                "password": "correct horse battery",
            }),
            ("/api/auth/register", {
                "username": "Ada",
                "email": "ada@example.com",
                "password": "short",
            }),
            ("/api/auth/login", {
                "email": "ada@example.com",
                "password": "short",
            }),
        )
        for path, payload in requests:
            with self.subTest(path=path, payload=payload):
                response = self.client.post(path, json=payload)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "invalid_request",
                )
        self.assertEqual(self.repository.users, {})

    def test_api_registration_login_session_and_logout(self):
        registration = self.client.post("/api/auth/register", json={
            "username": "Ada",
            "email": "ada@example.com",
            "password": "correct horse battery",
        })
        self.assertEqual(registration.status_code, 201)
        self.assertEqual(
            registration.get_json()["data"]["user"],
            {"id": 1, "username": "Ada", "email": "ada@example.com"},
        )

        login = self.client.post("/api/auth/login", json={
            "email": "ada@example.com",
            "password": "correct horse battery",
        })
        self.assertEqual(login.status_code, 200)
        cookie = login.headers.get("Set-Cookie", "")
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Lax", cookie)
        self.assertNotIn("password_hash", login.get_json()["data"]["user"])

        current = self.client.get("/api/auth/session")
        self.assertEqual(current.get_json()["data"]["authenticated"], True)

        logout = self.client.post("/api/auth/logout")
        self.assertEqual(logout.status_code, 200)
        self.assertEqual(
            logout.get_json()["data"],
            {"logged_out": True},
        )
        self.assertEqual(
            self.client.get("/api/auth/session").get_json()["data"],
            {"authenticated": False, "user": None},
        )

    def test_pending_database_never_reports_registration_or_login_success(self):
        client = create_app().test_client()
        for path, payload in (
            ("/api/auth/register", {
                "username": "Ada",
                "email": "ada@example.com",
                "password": "correct horse battery",
            }),
            ("/api/auth/login", {
                "email": "ada@example.com",
                "password": "correct horse battery",
            }),
        ):
            with self.subTest(path=path):
                response = client.post(path, json=payload)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "database_integration_pending",
                )


if __name__ == "__main__":
    unittest.main()

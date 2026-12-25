import unittest
from io import BytesIO

from app import create_app
from services.csv_upload import parse_csv_upload
from services.errors import APIError
from services.sql_safety import validate_read_only_select
from werkzeug.datastructures import FileStorage


class BackendAPITests(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config.update(TESTING=True)
        self.client = self.app.test_client()

    def test_status_reports_oracle_as_pending(self):
        response = self.client.get("/api/status")

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["data"]["status"], "ok")
        self.assertFalse(body["data"]["oracle"]["connected"])
        self.assertEqual(body["data"]["oracle"]["status"], "pending")

    def test_database_endpoint_returns_structured_pending_response(self):
        response = self.client.get("/api/datasets")

        self.assertEqual(response.status_code, 503)
        body = response.get_json()
        self.assertEqual(body["error"]["code"], "database_integration_pending")
        self.assertIn("no database operation was performed", body["error"]["message"])

    def test_query_is_validated_before_database_access(self):
        response = self.client.post("/api/query", json={"sql": "SELECT 1 FROM dual"})

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.get_json()["error"]["code"],
            "database_integration_pending",
        )

    def test_non_select_and_multiple_statements_are_rejected(self):
        queries = (
            "UPDATE employees SET salary = 0",
            "SELECT * FROM employees FOR UPDATE",
            "SELECT 1 FROM dual; DELETE FROM employees",
            "SELECT demo_seq.NEXTVAL FROM dual",
            "SELECT DBMS_LOCK.SLEEP(1) FROM dual",
            "SELECT 1 INTO OUTFILE 'output.csv' FROM dual",
        )
        for sql in queries:
            with self.subTest(sql=sql):
                response = self.client.post("/api/query", json={"sql": sql})
                self.assertEqual(response.status_code, 400)
                self.assertIn(response.get_json()["error"]["code"], {
                    "read_only_select_required",
                    "multiple_statements_not_allowed",
                })

    def test_read_only_validator_accepts_select(self):
        self.assertEqual(
            validate_read_only_select("SELECT name FROM students;"),
            "SELECT name FROM students;",
        )

    def test_csv_upload_parser_validates_and_returns_rows(self):
        upload = FileStorage(
            stream=BytesIO(b"name,score\r\nAda,95\r\n"),
            filename="students.csv",
        )

        parsed = parse_csv_upload(upload)

        self.assertEqual(parsed["columns"], ["name", "score"])
        self.assertEqual(parsed["rows"], [{"name": "Ada", "score": "95"}])

    def test_csv_upload_parser_rejects_inconsistent_rows(self):
        upload = FileStorage(
            stream=BytesIO(b"name,score\nAda\n"),
            filename="students.csv",
        )

        with self.assertRaises(APIError):
            parse_csv_upload(upload)

    def test_json_validation_is_consistent(self):
        response = self.client.post("/api/auth/register", json={"email": "invalid"})

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()["error"]["code"], "invalid_request")

    def test_local_frontend_origin_receives_cors_header(self):
        response = self.client.get(
            "/api/status",
            headers={"Origin": "http://localhost:5500"},
        )

        self.assertEqual(
            response.headers.get("Access-Control-Allow-Origin"),
            "http://localhost:5500",
        )


if __name__ == "__main__":
    unittest.main()

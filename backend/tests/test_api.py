import unittest
from io import BytesIO
from unittest.mock import Mock

from app import create_app
from services.csv_upload import parse_csv_upload
from services.errors import APIError, DatabaseIntegrationPending
from services.sql_safety import validate_read_only_select
from werkzeug.datastructures import FileStorage


class BackendAPITests(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config.update(TESTING=True)
        self.client = self.app.test_client()

    def authenticate_test_client(self, user_id=1):
        with self.client.session_transaction() as signed_session:
            signed_session["user"] = {
                "id": user_id,
                "username": "test",
                "email": "test@example.com",
            }

    def test_status_reports_oracle_as_pending(self):
        response = self.client.get("/api/status")

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["data"]["status"], "ok")
        self.assertFalse(body["data"]["oracle"]["connected"])
        self.assertEqual(body["data"]["oracle"]["status"], "pending")

    def test_database_endpoint_returns_structured_pending_response(self):
        self.authenticate_test_client()
        response = self.client.get("/api/datasets")

        self.assertEqual(response.status_code, 503)
        body = response.get_json()
        self.assertEqual(body["error"]["code"], "database_integration_pending")
        self.assertIn("no database operation was performed", body["error"]["message"])

    def test_dataset_endpoints_require_a_session(self):
        requests = (
            ("get", "/api/datasets", {}),
            ("get", "/api/datasets/1/tables", {}),
            ("post", "/api/datasets/upload", {}),
        )
        for method, path, kwargs in requests:
            with self.subTest(method=method, path=path):
                response = getattr(self.client, method)(path, **kwargs)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "authentication_required",
                )

    def test_authenticated_dataset_routes_report_pending_without_oracle(self):
        self.authenticate_test_client()
        requests = (
            ("get", "/api/datasets", {}),
            ("get", "/api/datasets/1/tables", {}),
            (
                "post",
                "/api/datasets/upload",
                {
                    "data": {
                        "file": (BytesIO(b"name,value\r\nAda,1\r\n"), "sample.csv")
                    },
                    "content_type": "multipart/form-data",
                },
            ),
        )
        for method, path, kwargs in requests:
            with self.subTest(method=method, path=path):
                response = getattr(self.client, method)(path, **kwargs)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "database_integration_pending",
                )

    def test_query_is_validated_before_database_access(self):
        self.authenticate_test_client()
        response = self.client.post("/api/query", json={"sql": "SELECT 1 FROM dual"})

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.get_json()["error"]["code"],
            "database_integration_pending",
        )

    def test_query_endpoint_requires_a_session(self):
        response = self.client.post("/api/query", json={"sql": "SELECT 1 FROM dual"})

        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.get_json()["error"]["code"],
            "authentication_required",
        )

    def test_non_select_and_multiple_statements_are_rejected(self):
        self.authenticate_test_client()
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

    def test_saved_query_routes_require_a_session(self):
        requests = (
            ("get", "/api/queries", {}),
            (
                "post",
                "/api/queries",
                {
                    "json": {
                        "query_name": "Recent students",
                        "sql": "SELECT name FROM students",
                    }
                },
            ),
            ("delete", "/api/queries/1", {}),
        )
        for method, path, kwargs in requests:
            with self.subTest(method=method, path=path):
                response = getattr(self.client, method)(path, **kwargs)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "authentication_required",
                )

    def test_history_routes_require_a_session(self):
        for path in ("/api/history", "/api/history/stats"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "authentication_required",
                )

    def test_saved_query_routes_scope_operations_to_session_user(self):
        service = Mock()
        service.list_saved_queries.return_value = []
        service.save_query.return_value = {"query_id": 5}
        service.delete_saved_query.return_value = {"deleted": True}
        self.app.extensions["database_service"] = service
        self.authenticate_test_client(user_id=42)

        listed = self.client.get("/api/queries")
        saved = self.client.post(
            "/api/queries",
            json={
                "user_id": 999,
                "query_name": "Recent students",
                "sql": "SELECT name FROM students",
            },
        )
        deleted = self.client.delete("/api/queries/5")

        self.assertEqual(listed.status_code, 200)
        self.assertEqual(saved.status_code, 201)
        self.assertEqual(deleted.status_code, 200)
        service.list_saved_queries.assert_called_once_with(user_id=42)
        service.save_query.assert_called_once_with(
            user_id=42,
            query_name="Recent students",
            sql="SELECT name FROM students",
        )
        service.delete_saved_query.assert_called_once_with(5, user_id=42)

    def test_history_routes_scope_operations_to_session_user(self):
        service = Mock()
        service.query_history.return_value = []
        service.query_history_stats.return_value = {"total_executions": 0}
        self.app.extensions["database_service"] = service
        self.authenticate_test_client(user_id=42)

        history = self.client.get("/api/history?limit=12&offset=3&user_id=999")
        stats = self.client.get("/api/history/stats")

        self.assertEqual(history.status_code, 200)
        self.assertEqual(stats.status_code, 200)
        service.query_history.assert_called_once_with(
            user_id=42,
            limit=12,
            offset=3,
        )
        service.query_history_stats.assert_called_once_with(user_id=42)

    def test_saved_and_history_endpoints_report_pending_without_oracle(self):
        self.authenticate_test_client()
        requests = (
            ("get", "/api/queries", {}),
            (
                "post",
                "/api/queries",
                {
                    "json": {
                        "query_name": "Recent students",
                        "sql": "SELECT name FROM students",
                    }
                },
            ),
            ("delete", "/api/queries/1", {}),
            ("get", "/api/history", {}),
            ("get", "/api/history/stats", {}),
        )
        for method, path, kwargs in requests:
            with self.subTest(method=method, path=path):
                response = getattr(self.client, method)(path, **kwargs)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "database_integration_pending",
                )

    def test_insights_and_visualization_routes_require_a_session(self):
        requests = (
            ("insights", {"table": "STUDENTS"}),
            (
                "visualizations",
                {
                    "table": "STUDENTS",
                    "x_column": "name",
                    "y_column": "cgpa",
                    "aggregation": "average",
                },
            ),
        )
        for endpoint, payload in requests:
            with self.subTest(endpoint=endpoint):
                response = self.client.post(f"/api/{endpoint}", json=payload)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "authentication_required",
                )

    def test_insights_and_visualization_use_session_user_and_report_pending(self):
        service = Mock()
        service.generate_insights.side_effect = DatabaseIntegrationPending()
        service.visualization_data.side_effect = DatabaseIntegrationPending()
        self.app.extensions["database_service"] = service
        self.authenticate_test_client(user_id=42)

        insights = self.client.post(
            "/api/insights",
            json={"table": "STUDENTS", "user_id": 999},
        )
        visualization = self.client.post(
            "/api/visualizations",
            json={
                "table": "STUDENTS",
                "x_column": "name",
                "y_column": "cgpa",
                "aggregation": "average",
                "user_id": 999,
            },
        )

        for response in (insights, visualization):
            self.assertEqual(response.status_code, 503)
            self.assertEqual(
                response.get_json()["error"]["code"],
                "database_integration_pending",
            )
        service.generate_insights.assert_called_once_with(
            "STUDENTS",
            user_id=42,
        )
        service.visualization_data.assert_called_once_with(
            user_id=42,
            table="STUDENTS",
            x_column="name",
            y_column="cgpa",
            aggregation="average",
        )

    def test_insights_and_visualization_return_real_service_pending_response(self):
        self.authenticate_test_client()
        requests = (
            ("insights", {"table": "STUDENTS"}),
            (
                "visualizations",
                {
                    "table": "STUDENTS",
                    "x_column": "name",
                    "y_column": "cgpa",
                    "aggregation": "average",
                },
            ),
        )

        for endpoint, payload in requests:
            with self.subTest(endpoint=endpoint):
                response = self.client.post(f"/api/{endpoint}", json=payload)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(
                    response.get_json()["error"]["code"],
                    "database_integration_pending",
                )

    def test_visualization_rejects_unknown_aggregation(self):
        self.authenticate_test_client()

        response = self.client.post(
            "/api/visualizations",
            json={
                "table": "STUDENTS",
                "x_column": "name",
                "y_column": "cgpa",
                "aggregation": "median",
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.get_json()["error"]["code"],
            "invalid_request",
        )

    def test_schema_route_requires_a_session(self):
        response = self.client.get("/api/schema")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.get_json()["error"]["code"],
            "authentication_required",
        )

    def test_schema_uses_session_user_and_reports_pending(self):
        service = Mock()
        service.get_schema.side_effect = DatabaseIntegrationPending()
        self.app.extensions["database_service"] = service
        self.authenticate_test_client(user_id=42)

        response = self.client.get(
            "/api/schema?table=STUDENTS&user_id=999"
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.get_json()["error"]["code"],
            "database_integration_pending",
        )
        service.get_schema.assert_called_once_with(
            user_id=42,
            table="STUDENTS",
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

    def test_local_frontend_origins_receive_cors_header(self):
        for origin in (
            "http://localhost:5500",
            "http://localhost:5503",
            "http://127.0.0.1:5503",
        ):
            with self.subTest(origin=origin):
                response = self.client.get(
                    "/api/status",
                    headers={"Origin": origin},
                )

                self.assertEqual(
                    response.headers.get("Access-Control-Allow-Origin"),
                    origin,
                )
                self.assertEqual(
                    response.headers.get("Access-Control-Allow-Credentials"),
                    "true",
                )


if __name__ == "__main__":
    unittest.main()

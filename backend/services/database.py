import os
import time

import oracledb

from services.errors import APIError, DatabaseIntegrationPending


class DatabaseService:
    """Database boundary for routes. Login, datasets and queries use Oracle."""

    def _connect(self, user=None, password_variable="ORACLE_PASSWORD"):
        password = os.environ.get(password_variable)
        if not password:
            self._pending()

        oracledb.init_oracle_client(
            lib_dir=os.environ.get("ORACLE_CLIENT_DIR", r"D:\instantclient_19_33")
        )
        return oracledb.connect(
            user=user or os.environ.get("ORACLE_USER", "YUKI"),
            password=password,
            dsn=os.environ.get("ORACLE_DSN", "localhost:1521/XE"),
        )

    def integration_status(self):
        return {"configured": False, "connected": False, "status": "pending"}

    def _pending(self):
        raise DatabaseIntegrationPending()

    def register_user(self, *, username, email, password_hash):
        taken = APIError(409, "email_taken", "An account with this email already exists.")

        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT COUNT(*) FROM USERS WHERE LOWER(EMAIL) = LOWER(:email)",
                    email=email,
                )
                if cursor.fetchone()[0]:
                    raise taken

                cursor.execute("SELECT SEQ_USERS.NEXTVAL FROM DUAL")
                user_id = cursor.fetchone()[0]

                try:
                    cursor.execute(
                        "INSERT INTO USERS (USER_ID, USERNAME, EMAIL, PASSWORD) "
                        "VALUES (:user_id, :username, :email, 'SEE_LOGIN')",
                        user_id=user_id,
                        username=username,
                        email=email,
                    )
                    cursor.execute(
                        "INSERT INTO LOGIN "
                        "(LOGIN_ID, USER_ID, LOGIN_EMAIL, PASSWORD_HASH) "
                        "VALUES (SEQ_LOGIN.NEXTVAL, :user_id, LOWER(:email), :password_hash)",
                        user_id=user_id,
                        email=email,
                        password_hash=password_hash,
                    )
                except oracledb.IntegrityError as error:
                    if "UQ_LOGIN_EMAIL" in str(error):
                        raise taken from error
                    raise

            connection.commit()

        return {"user_id": user_id, "username": username, "email": email}

    def find_user_by_email(self, email):
        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT u.USER_ID, u.USERNAME, u.EMAIL, l.PASSWORD_HASH "
                    "FROM USERS u JOIN LOGIN l ON l.USER_ID = u.USER_ID "
                    "WHERE l.LOGIN_EMAIL = LOWER(:email) AND l.IS_ACTIVE = 1",
                    email=email,
                )
                row = cursor.fetchone()

        if row is None:
            return None
        return dict(zip(("user_id", "username", "email", "password_hash"), row))

    def list_datasets(self, *, user_id):
        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT DATASET_ID, DATASET_NAME, SOURCE_TYPE, CREATED_AT "
                    "FROM DATASETS WHERE OWNER_USER_ID = :user_id ORDER BY DATASET_ID",
                    user_id=user_id,
                )
                rows = cursor.fetchall()

        return [
            {
                "dataset_id": row[0],
                "dataset_name": row[1],
                "source_type": row[2],
                "created_at": row[3].isoformat() if row[3] else None,
            }
            for row in rows
        ]

    def list_tables(self, dataset_id, *, user_id):
        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT t.TABLE_ID, t.DATASET_ID, t.TABLE_NAME, t.ROW_COUNT "
                    "FROM DATABASE_TABLES t JOIN DATASETS d ON d.DATASET_ID = t.DATASET_ID "
                    "WHERE t.DATASET_ID = :dataset_id AND d.OWNER_USER_ID = :user_id "
                    "ORDER BY t.TABLE_ID",
                    dataset_id=dataset_id,
                    user_id=user_id,
                )
                rows = cursor.fetchall()

        keys = ("table_id", "dataset_id", "table_name", "row_count")
        return [dict(zip(keys, row)) for row in rows]

    def rename_dataset(self, dataset_id, name, *, user_id):
        return self._change_dataset(
            "UPDATE DATASETS SET DATASET_NAME = :name "
            "WHERE DATASET_ID = :dataset_id AND OWNER_USER_ID = :user_id",
            name=name, dataset_id=dataset_id, user_id=user_id,
        )

    def delete_dataset(self, dataset_id, *, user_id):
        return self._change_dataset(
            "DELETE FROM DATASETS "
            "WHERE DATASET_ID = :dataset_id AND OWNER_USER_ID = :user_id",
            dataset_id=dataset_id, user_id=user_id,
        )

    def _change_dataset(self, statement, **values):
        with self._connect() as connection:
            with connection.cursor() as cursor:
                try:
                    cursor.execute(statement, values)
                except oracledb.DatabaseError as error:
                    raise APIError(400, "database_error", str(error)) from error
                if cursor.rowcount == 0:
                    raise APIError(404, "not_found", "Dataset not found.")
            connection.commit()
        return {"dataset_id": values["dataset_id"]}

    def upload_dataset(self, *, user_id, filename, columns, rows):
        return self._pending()

    def execute_select(self, sql, *, user_id):
        with self._connect("SQLI_SANDBOX", "SANDBOX_PASSWORD") as connection:
            connection.call_timeout = 10000
            with connection.cursor() as cursor:
                try:
                    start = time.perf_counter()
                    cursor.execute(sql.strip().rstrip(";"))
                    found = cursor.fetchmany(500)
                    elapsed = round((time.perf_counter() - start) * 1000, 2)
                    cols = [column[0] for column in cursor.description]
                    rows = [[self._clean(value) for value in row] for row in found]
                except oracledb.DatabaseError as error:
                    raise APIError(400, "query_error", str(error)) from error

        return {
            "cols": cols,
            "rows": rows,
            "rows_returned": len(rows),
            "execution_time_ms": elapsed,
        }

    def _clean(self, value):
        if hasattr(value, "read"):
            value = value.read()
        if isinstance(value, bytes):
            return value.hex()
        if hasattr(value, "isoformat"):
            return value.isoformat()
        return value

    def generate_insights(self, table, *, user_id):
        return self._pending()

    def visualization_data(self, *, user_id, table, x_column, y_column, aggregation):
        return self._pending()

    def query_history(self, *, user_id, limit, offset):
        return self._pending()

    def query_history_stats(self, *, user_id):
        return self._pending()

    def get_schema(self, *, user_id, table=None):
        return self._pending()

    def list_saved_queries(self, *, user_id):
        return self._pending()

    def save_query(self, *, user_id, query_name, sql):
        return self._pending()

    def delete_saved_query(self, query_id, *, user_id):
        return self._pending()
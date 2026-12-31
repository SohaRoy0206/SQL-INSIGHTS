import os
import re
import time
from decimal import Decimal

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
        try:
            with self._connect():
                return {"configured": True, "connected": True, "status": "connected"}
        except Exception:
            return {"configured": True, "connected": False, "status": "disconnected"}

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
                        "VALUES (SEQ_LOGIN.NEXTVAL, :user_id, :email, :password_hash)",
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

    def _run_select(self, sql, *, user_id):
        with self._connect("SQLI_SANDBOX", "SANDBOX_PASSWORD") as connection:
            connection.call_timeout = 10000
            connection.current_schema = os.environ.get("ORACLE_USER", "YUKI")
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

    def get_schema(self, *, user_id, table=None):
        return self._pending()

    def save_query(self, *, user_id, query_name, sql):
        return self._pending()

    def delete_saved_query(self, query_id, *, user_id):
        return self._pending()

    def execute_select(self, sql, *, user_id):
        try:
            result = self._run_select(sql, user_id=user_id)
        except APIError:
            self._log_query(sql, user_id, None, 0, "Error")
            raise
        self._log_query(sql, user_id, result["execution_time_ms"], result["rows_returned"], "Success")
        return result

    def _log_query(self, sql, user_id, elapsed, count, status):
        try:
            with self._connect() as connection:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "SELECT d.DATASET_ID, t.TABLE_NAME FROM DATASETS d "
                        "LEFT JOIN DATABASE_TABLES t ON t.DATASET_ID = d.DATASET_ID "
                        "WHERE d.OWNER_USER_ID = :user_id ORDER BY d.DATASET_ID",
                        user_id=user_id,
                    )
                    found = cursor.fetchall()
                    if not found:
                        return
                    words = set(re.findall(r"\w+", sql.upper()))
                    dataset_id = next(
                        (d for d, t in found if t and t.upper() in words), found[0][0]
                    )
                    cursor.execute(
                        "INSERT INTO QUERY_HISTORY (EXECUTION_ID, USER_ID, DATASET_ID, "
                        "EXECUTION_TIME_MS, ROWS_RETURNED, EXECUTION_STATUS, EXECUTED_AT, SQL_TEXT) "
                        "VALUES (SEQ_QUERY_HISTORY.NEXTVAL, :1, :2, :3, :4, :5, SYSTIMESTAMP, :6)",
                        [user_id, dataset_id, elapsed, count, status, sql[:1000]],
                    )
                connection.commit()
        except oracledb.DatabaseError as error:
            print("History was not saved:", error)

    def query_history(self, *, user_id, limit, offset):
        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT EXECUTION_ID, QUERY_ID, DATASET_ID, EXECUTION_TIME_MS, "
                    "ROWS_RETURNED, EXECUTION_STATUS, EXECUTED_AT, SQL_TEXT FROM ("
                    "SELECT h.*, ROW_NUMBER() OVER (ORDER BY EXECUTED_AT DESC, EXECUTION_ID DESC) RN "
                    "FROM QUERY_HISTORY h WHERE USER_ID = :user_id) "
                    "WHERE RN > :first_row AND RN <= :last_row ORDER BY RN",
                    user_id=user_id, first_row=offset, last_row=offset + limit,
                )
                keys = [column[0].lower() for column in cursor.description]
                return [
                    {k: self._clean(v) for k, v in zip(keys, row)}
                    for row in cursor.fetchall()
                ]

    def query_history_stats(self, *, user_id):
        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT COUNT(*), NVL(SUM(ROWS_RETURNED), 0), "
                    "NVL(SUM(CASE WHEN UPPER(EXECUTION_STATUS) = 'SUCCESS' THEN 1 ELSE 0 END), 0), "
                    "NVL(ROUND(AVG(EXECUTION_TIME_MS), 2), 0) "
                    "FROM QUERY_HISTORY WHERE USER_ID = :user_id",
                    user_id=user_id,
                )
                total, rows, good, average = cursor.fetchone()
        return {
            "total_executions": int(total),
            "total_rows_returned": int(rows),
            "successful_executions": int(good),
            "failed_executions": int(total - good),
            "average_execution_time_ms": float(average),
        }

    def list_saved_queries(self, *, user_id):
        return []

    def upload_dataset(self, *, user_id, filename, columns, rows):
        reserved = {"ACCESS", "COMMENT", "DATE", "DESC", "GROUP", "LEVEL", "MODE", "NUMBER",
                    "ORDER", "SIZE", "USER", "UID", "ROWID", "ROWNUM", "START", "TABLE",
                    "FROM", "SELECT", "WHERE", "BY", "TO", "IN", "IS", "ON", "OR", "AND"}
        names, values, types, sizes = [], [], [], []
        for index, column in enumerate(columns, start=1):
            name = re.sub(r"[^A-Z0-9_]", "_", column.upper())
            if not name[0].isalpha():
                name = "C_" + name
            name = name[:24]
            if name in reserved:
                name += "_COL"
            if name in names:
                name = f"{name}_{index}"
            names.append(name)

            data = [row[column].strip() for row in rows]
            numeric = any(data) and all(
                not v or (len(v) <= 30 and re.fullmatch(r"-?(0|[1-9]\d*)(\.\d+)?", v))
                for v in data
            )
            if numeric:
                types.append("NUMBER")
                sizes.append(oracledb.DB_TYPE_NUMBER)
                values.append([Decimal(v) if v else None for v in data])
            else:
                if any(len(v.encode("utf-8")) > 4000 for v in data):
                    raise APIError(400, "invalid_csv", f"A value in '{column}' is too long.")
                types.append("VARCHAR2(4000)")
                sizes.append(4000)
                values.append([v or None for v in data])

        with self._connect() as connection:
            with connection.cursor() as cursor:
                cursor.execute("SELECT SEQ_DATASETS.NEXTVAL FROM DUAL")
                dataset_id = cursor.fetchone()[0]
                table = f"CSV_{dataset_id}"
                created = False
                try:
                    spec = ", ".join(f"{n} {t}" for n, t in zip(names, types))
                    cursor.execute(f"CREATE TABLE {table} ({spec})")
                    created = True
                    if rows:
                        binds = ", ".join(f":{i}" for i in range(1, len(names) + 1))
                        cursor.setinputsizes(*sizes)
                        cursor.executemany(
                            f"INSERT INTO {table} VALUES ({binds})",
                            [list(item) for item in zip(*values)],
                        )
                    cursor.execute(f"GRANT SELECT ON {table} TO SQLI_SANDBOX")
                    cursor.execute(
                        "INSERT INTO DATASETS (DATASET_ID, OWNER_USER_ID, DATASET_NAME, "
                        "SOURCE_TYPE, CREATED_AT) VALUES (:1, :2, :3, 'CSV', SYSTIMESTAMP)",
                        [dataset_id, user_id, filename[:-4][:100]],
                    )
                    cursor.execute(
                        "INSERT INTO DATABASE_TABLES (TABLE_ID, DATASET_ID, TABLE_NAME, ROW_COUNT) "
                        "VALUES (SEQ_DATABASE_TABLES.NEXTVAL, :1, :2, :3)",
                        [dataset_id, table, len(rows)],
                    )
                    connection.commit()
                except oracledb.DatabaseError as error:
                    connection.rollback()
                    if created:
                        cursor.execute(f"DROP TABLE {table} PURGE")
                    raise APIError(400, "database_error", str(error)) from error

        return {"dataset_id": dataset_id, "table_name": table, "row_count": len(rows)}


def _delete_dataset_and_tables(self, dataset_id, *, user_id):
    import re

    with self._connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT t.TABLE_NAME FROM DATABASE_TABLES t "
                "JOIN DATASETS d ON d.DATASET_ID = t.DATASET_ID "
                "WHERE d.DATASET_ID = :1 AND d.OWNER_USER_ID = :2",
                [dataset_id, user_id],
            )
            names = [row[0] for row in cursor.fetchall()]
            cursor.execute(
                "DELETE FROM DATASETS WHERE DATASET_ID = :1 AND OWNER_USER_ID = :2",
                [dataset_id, user_id],
            )
            if cursor.rowcount == 0:
                raise APIError(404, "not_found", "Dataset not found.")
            connection.commit()

            # Only uploaded CSV tables are dropped, never app tables.
            for name in names:
                if re.fullmatch(r"CSV_[0-9]+", name, re.IGNORECASE):
                    try:
                        cursor.execute(f"DROP TABLE {name} PURGE")
                    except oracledb.DatabaseError as error:
                        if "ORA-00942" not in str(error):
                            raise


DatabaseService.delete_dataset = _delete_dataset_and_tables

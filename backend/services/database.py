import os

import oracledb

from services.errors import APIError, DatabaseIntegrationPending


class DatabaseService:
    """Database boundary for routes. Register and login use Oracle."""

    def _connect(self):
        password = os.environ.get("ORACLE_PASSWORD")
        if not password:
            self._pending()

        oracledb.init_oracle_client(
            lib_dir=os.environ.get("ORACLE_CLIENT_DIR", r"D:\instantclient_19_33")
        )
        return oracledb.connect(
            user=os.environ.get("ORACLE_USER", "YUKI"),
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
                    # The real password hash is stored only in LOGIN.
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
        return self._pending()

    def list_tables(self, dataset_id, *, user_id):
        return self._pending()

    def upload_dataset(self, *, user_id, filename, columns, rows):
        return self._pending()

    def execute_select(self, sql, *, user_id):
        return self._pending()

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
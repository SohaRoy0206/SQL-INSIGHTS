from services.errors import DatabaseIntegrationPending


class DatabaseService:
    """Database boundary for routes; Oracle connection details are supplied separately."""

    def integration_status(self):
        return {
            "configured": False,
            "connected": False,
            "status": "pending",
        }

    def _pending(self):
        raise DatabaseIntegrationPending()

    def register_user(self, *, username, email, password_hash):
        return self._pending()

    def find_user_by_email(self, email):
        return self._pending()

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

    def visualization_data(
        self,
        *,
        user_id,
        table,
        x_column,
        y_column,
        aggregation,
    ):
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

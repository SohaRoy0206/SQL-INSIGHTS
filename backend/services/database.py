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

    def register_user(self, *, username, email, password):
        return self._pending()

    def login_user(self, *, email, password):
        return self._pending()

    def logout_user(self):
        return self._pending()

    def list_datasets(self):
        return self._pending()

    def list_tables(self, dataset_id):
        return self._pending()

    def upload_dataset(self, *, filename, columns, rows):
        return self._pending()

    def execute_select(self, sql):
        return self._pending()

    def generate_insights(self, table):
        return self._pending()

    def visualization_data(self, *, table, x_column, y_column, aggregation):
        return self._pending()

    def query_history(self, *, limit, offset):
        return self._pending()

    def query_history_stats(self):
        return self._pending()

    def get_schema(self, *, table=None):
        return self._pending()

    def list_saved_queries(self):
        return self._pending()

    def save_query(self, *, query_name, sql):
        return self._pending()

    def delete_saved_query(self, query_id):
        return self._pending()

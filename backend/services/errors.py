class APIError(Exception):
    def __init__(self, status_code, code, message):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


class DatabaseIntegrationPending(APIError):
    def __init__(self):
        super().__init__(
            503,
            "database_integration_pending",
            "Oracle database integration is pending; no database operation was performed.",
        )

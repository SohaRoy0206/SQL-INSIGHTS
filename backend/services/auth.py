from werkzeug.security import check_password_hash, generate_password_hash

from services.errors import APIError


class AuthenticationService:
    """Hash credentials and authenticate against the configured user repository."""

    def __init__(self, user_repository):
        self.user_repository = user_repository

    def register_user(self, *, username, email, password):
        password_hash = generate_password_hash(password, method="scrypt")
        record = self.user_repository.register_user(
            username=username,
            email=email,
            password_hash=password_hash,
        )
        return self._public_user(record)

    def login_user(self, *, email, password):
        record = self.user_repository.find_user_by_email(email)
        stored_hash = record.get("password_hash") if isinstance(record, dict) else None
        try:
            valid_password = (
                isinstance(stored_hash, str)
                and check_password_hash(stored_hash, password)
            )
        except ValueError:
            valid_password = False

        if not valid_password:
            raise APIError(401, "invalid_credentials", "Email or password is incorrect.")
        return self._public_user(record)

    @staticmethod
    def _public_user(record):
        if not isinstance(record, dict) or not all(
            key in record for key in ("user_id", "username", "email")
        ):
            raise APIError(
                500,
                "authentication_service_error",
                "The authentication service returned an invalid user record.",
            )
        return {
            "id": record["user_id"],
            "username": record["username"],
            "email": record["email"],
        }

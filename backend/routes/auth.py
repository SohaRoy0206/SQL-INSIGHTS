from flask import Blueprint

from routes.common import (
    database_service,
    email_address,
    json_object,
    required_password,
    required_string,
    success,
)


auth_blueprint = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_blueprint.post("/register")
def register():
    payload = json_object()
    username = required_string(payload, "username", maximum=50)
    email = email_address(payload)
    password = required_password(payload, minimum=8)
    return success(
        database_service().register_user(username=username, email=email, password=password),
        201,
    )


@auth_blueprint.post("/login")
def login():
    payload = json_object()
    email = email_address(payload)
    password = required_password(payload)
    return success(database_service().login_user(email=email, password=password))


@auth_blueprint.post("/logout")
def logout():
    return success(database_service().logout_user())

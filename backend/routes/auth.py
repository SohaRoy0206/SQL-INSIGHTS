from flask import Blueprint, session

from routes.common import (
    database_service,
    email_address,
    json_object,
    required_password,
    required_string,
    success,
)
from services.auth import AuthenticationService


auth_blueprint = Blueprint("auth", __name__, url_prefix="/api/auth")


def authentication_service():
    return AuthenticationService(database_service())


@auth_blueprint.post("/register")
def register():
    payload = json_object()
    username = required_string(payload, "username", maximum=50)
    email = email_address(payload)
    password = required_password(payload, minimum=8)
    user = authentication_service().register_user(
        username=username,
        email=email,
        password=password,
    )
    return success({"user": user}, 201)


@auth_blueprint.post("/login")
def login():
    payload = json_object()
    email = email_address(payload)
    password = required_password(payload, minimum=8)
    user = authentication_service().login_user(email=email, password=password)
    session.clear()
    session.permanent = True
    session["user"] = user
    return success({"user": user})


@auth_blueprint.post("/logout")
def logout():
    session.clear()
    return success({"logged_out": True})


@auth_blueprint.get("/session")
def current_session():
    user = session.get("user")
    if not isinstance(user, dict):
        return success({"authenticated": False, "user": None})
    return success({"authenticated": True, "user": user})

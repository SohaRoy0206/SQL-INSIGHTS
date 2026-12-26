import re

from flask import current_app, jsonify, request, session
from werkzeug.exceptions import BadRequest

from services.errors import APIError


def database_service():
    return current_app.extensions["database_service"]


def authenticated_user():
    user = session.get("user")
    if not isinstance(user, dict) or user.get("id") is None:
        raise APIError(401, "authentication_required", "Sign in to access this resource.")
    return user


def json_object():
    if not request.is_json:
        raise APIError(
            415,
            "unsupported_media_type",
            "Send a JSON request body with Content-Type: application/json.",
        )
    try:
        payload = request.get_json()
    except BadRequest as error:
        raise APIError(400, "invalid_json", "The request body is not valid JSON.") from error
    if not isinstance(payload, dict):
        raise APIError(400, "invalid_request", "The JSON request body must be an object.")
    return payload


def required_string(payload, field, *, minimum=1, maximum=255):
    value = payload.get(field)
    if not isinstance(value, str):
        raise APIError(400, "invalid_request", f"'{field}' must be a string.")
    value = value.strip()
    if not minimum <= len(value) <= maximum:
        raise APIError(
            400,
            "invalid_request",
            f"'{field}' must contain between {minimum} and {maximum} characters.",
        )
    return value


def required_password(payload, *, minimum=1, maximum=128):
    value = payload.get("password")
    if not isinstance(value, str) or not minimum <= len(value) <= maximum:
        raise APIError(
            400,
            "invalid_request",
            f"'password' must contain between {minimum} and {maximum} characters.",
        )
    return value


def email_address(payload):
    email = required_string(payload, "email", maximum=254)
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise APIError(400, "invalid_request", "'email' must be a valid email address.")
    return email.lower()


def success(data, status=200):
    return jsonify({"data": data}), status

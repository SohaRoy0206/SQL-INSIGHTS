from flask import Blueprint, request

from routes.common import authenticated_user, database_service, success
from services.errors import APIError


history_blueprint = Blueprint("history", __name__, url_prefix="/api/history")


@history_blueprint.get("")
def query_history():
    user = authenticated_user()
    try:
        limit = int(request.args.get("limit", "50"))
        offset = int(request.args.get("offset", "0"))
    except ValueError as error:
        raise APIError(400, "invalid_request", "'limit' and 'offset' must be integers.") from error
    if not 1 <= limit <= 200 or offset < 0:
        raise APIError(
            400,
            "invalid_request",
            "'limit' must be between 1 and 200 and 'offset' must be non-negative.",
        )
    return success(
        database_service().query_history(
            user_id=user["id"],
            limit=limit,
            offset=offset,
        )
    )


@history_blueprint.get("/stats")
def query_history_stats():
    user = authenticated_user()
    return success(database_service().query_history_stats(user_id=user["id"]))

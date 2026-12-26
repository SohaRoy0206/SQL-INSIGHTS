from flask import Blueprint, request

from routes.common import authenticated_user, database_service, success
from services.errors import APIError


schema_blueprint = Blueprint("schema", __name__, url_prefix="/api/schema")


@schema_blueprint.get("")
def schema():
    user = authenticated_user()
    table = request.args.get("table")
    if table is not None and (not table.strip() or len(table) > 128):
        raise APIError(
            400,
            "invalid_request",
            "'table' must contain between 1 and 128 characters.",
        )
    return success(
        database_service().get_schema(
            user_id=user["id"],
            table=table.strip() if table else None,
        )
    )

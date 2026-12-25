from flask import Blueprint, request

from routes.common import database_service, success
from services.errors import APIError


schema_blueprint = Blueprint("schema", __name__, url_prefix="/api/schema")


@schema_blueprint.get("")
def schema():
    table = request.args.get("table")
    if table is not None and (not table.strip() or len(table) > 128):
        raise APIError(
            400,
            "invalid_request",
            "'table' must contain between 1 and 128 characters.",
        )
    return success(database_service().get_schema(table=table.strip() if table else None))

from flask import Blueprint, current_app

from routes.common import (
    authenticated_user,
    database_service,
    json_object,
    required_string,
    success,
)
from services.sql_safety import validate_read_only_select


playground_blueprint = Blueprint("playground", __name__, url_prefix="/api")


@playground_blueprint.post("/query")
def execute_query():
    user = authenticated_user()
    payload = json_object()
    sql = required_string(
        payload,
        "sql",
        maximum=current_app.config["MAX_SQL_LENGTH"],
    )
    validate_read_only_select(sql)
    return success(database_service().execute_select(sql, user_id=user["id"]))

from flask import Blueprint, current_app

from routes.common import (
    authenticated_user,
    database_service,
    json_object,
    required_string,
    success,
)
from services.errors import APIError
from services.sql_safety import validate_read_only_select


saved_queries_blueprint = Blueprint("saved_queries", __name__, url_prefix="/api/queries")


@saved_queries_blueprint.get("")
def list_saved_queries():
    user = authenticated_user()
    return success(database_service().list_saved_queries(user_id=user["id"]))


@saved_queries_blueprint.post("")
def save_query():
    user = authenticated_user()
    payload = json_object()
    query_name = required_string(payload, "query_name", maximum=120)
    sql = required_string(payload, "sql", maximum=current_app.config["MAX_SQL_LENGTH"])
    validate_read_only_select(sql)
    return success(
        database_service().save_query(
            user_id=user["id"],
            query_name=query_name,
            sql=sql,
        ),
        201,
    )


@saved_queries_blueprint.delete("/<query_id>")
def delete_saved_query(query_id):
    user = authenticated_user()
    if not query_id.isdigit() or int(query_id) < 1:
        raise APIError(400, "invalid_request", "'query_id' must be a positive integer.")
    return success(
        database_service().delete_saved_query(
            int(query_id),
            user_id=user["id"],
        )
    )

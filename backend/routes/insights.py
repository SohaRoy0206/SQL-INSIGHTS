from flask import Blueprint

from routes.common import (
    authenticated_user,
    database_service,
    json_object,
    required_string,
    success,
)


insights_blueprint = Blueprint("insights", __name__, url_prefix="/api")


@insights_blueprint.post("/insights")
def dataset_insights():
    user = authenticated_user()
    payload = json_object()
    table = required_string(payload, "table", maximum=128)
    return success(
        database_service().generate_insights(table, user_id=user["id"])
    )

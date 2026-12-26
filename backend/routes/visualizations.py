from flask import Blueprint

from routes.common import (
    authenticated_user,
    database_service,
    json_object,
    required_string,
    success,
)
from services.errors import APIError


visualizations_blueprint = Blueprint("visualizations", __name__, url_prefix="/api")


@visualizations_blueprint.post("/visualizations")
def visualization_data():
    user = authenticated_user()
    payload = json_object()
    table = required_string(payload, "table", maximum=128)
    x_column = required_string(payload, "x_column", maximum=128)
    y_column = required_string(payload, "y_column", maximum=128)
    aggregation = payload.get("aggregation", "none")
    if not isinstance(aggregation, str) or aggregation not in {
        "none",
        "sum",
        "average",
        "count",
        "minimum",
        "maximum",
    }:
        raise APIError(
            400,
            "invalid_request",
            "'aggregation' must be one of none, sum, average, count, minimum, or maximum.",
        )
    return success(
        database_service().visualization_data(
            user_id=user["id"],
            table=table,
            x_column=x_column,
            y_column=y_column,
            aggregation=aggregation,
        )
    )

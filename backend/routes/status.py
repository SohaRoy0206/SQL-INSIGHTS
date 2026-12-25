from flask import Blueprint

from routes.common import database_service, success


status_blueprint = Blueprint("status", __name__, url_prefix="/api")


@status_blueprint.get("/status")
def status():
    return success(
        {
            "service": "sql-insights-api",
            "status": "ok",
            "oracle": database_service().integration_status(),
        }
    )

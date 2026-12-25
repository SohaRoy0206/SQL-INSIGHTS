from routes.auth import auth_blueprint
from routes.datasets import datasets_blueprint
from routes.history import history_blueprint
from routes.insights import insights_blueprint
from routes.playground import playground_blueprint
from routes.saved_queries import saved_queries_blueprint
from routes.schema import schema_blueprint
from routes.status import status_blueprint
from routes.visualizations import visualizations_blueprint


def register_blueprints(app):
    for blueprint in (
        status_blueprint,
        auth_blueprint,
        datasets_blueprint,
        playground_blueprint,
        insights_blueprint,
        visualizations_blueprint,
        history_blueprint,
        schema_blueprint,
        saved_queries_blueprint,
    ):
        app.register_blueprint(blueprint)

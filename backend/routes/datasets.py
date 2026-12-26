from flask import Blueprint, request

from routes.common import authenticated_user, database_service, success
from services.csv_upload import parse_csv_upload
from services.errors import APIError


datasets_blueprint = Blueprint("datasets", __name__, url_prefix="/api/datasets")


@datasets_blueprint.get("")
def list_datasets():
    user = authenticated_user()
    return success(database_service().list_datasets(user_id=user["id"]))


@datasets_blueprint.get("/<int:dataset_id>/tables")
def list_dataset_tables(dataset_id):
    if dataset_id < 1:
        raise APIError(400, "invalid_request", "'dataset_id' must be a positive integer.")
    user = authenticated_user()
    return success(database_service().list_tables(dataset_id, user_id=user["id"]))


@datasets_blueprint.post("/upload")
def upload_csv():
    user = authenticated_user()
    uploaded_file = request.files.get("file")
    if uploaded_file is None:
        raise APIError(400, "invalid_request", "Provide a CSV file in the 'file' form field.")
    parsed = parse_csv_upload(uploaded_file)
    return success(
        database_service().upload_dataset(
            user_id=user["id"],
            filename=parsed["filename"],
            columns=parsed["columns"],
            rows=parsed["rows"],
        ),
        201,
    )


from routes.common import json_object, required_string


@datasets_blueprint.post("/<int:dataset_id>/rename")
def rename_dataset(dataset_id):
    user = authenticated_user()
    name = required_string(json_object(), "name", maximum=100)
    return success(database_service().rename_dataset(dataset_id, name, user_id=user["id"]))


@datasets_blueprint.post("/<int:dataset_id>/delete")
def delete_dataset(dataset_id):
    user = authenticated_user()
    return success(database_service().delete_dataset(dataset_id, user_id=user["id"]))

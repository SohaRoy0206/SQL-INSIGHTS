import csv
import io

from werkzeug.utils import secure_filename

from services.errors import APIError


MAX_CSV_BYTES = 2 * 1024 * 1024
MAX_CSV_ROWS = 100_000
MAX_CSV_COLUMNS = 500


def parse_csv_upload(uploaded_file):
    filename = secure_filename(uploaded_file.filename or "")
    if not filename or not filename.lower().endswith(".csv"):
        raise APIError(400, "invalid_csv", "The uploaded file must have a .csv filename.")

    content = uploaded_file.stream.read(MAX_CSV_BYTES + 1)
    if len(content) > MAX_CSV_BYTES:
        raise APIError(413, "file_too_large", "CSV files must be 2 MB or smaller.")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise APIError(400, "invalid_csv", "The CSV file must use UTF-8 text encoding.") from error

    try:
        reader = csv.reader(io.StringIO(text, newline=""), strict=True)
        headers = next(reader, None)
        if not headers:
            raise APIError(400, "invalid_csv", "The CSV file must include a header row.")
        headers = [header.strip() for header in headers]
        if len(headers) > MAX_CSV_COLUMNS:
            raise APIError(400, "invalid_csv", "The CSV file has too many columns.")
        if any(not header for header in headers):
            raise APIError(400, "invalid_csv", "CSV column names must not be blank.")
        normalized_headers = [header.casefold() for header in headers]
        if len(set(normalized_headers)) != len(normalized_headers):
            raise APIError(400, "invalid_csv", "CSV column names must be unique.")

        rows = []
        for row_number, values in enumerate(reader, start=2):
            if not values:
                continue
            if len(values) != len(headers):
                raise APIError(
                    400,
                    "invalid_csv",
                    f"CSV row {row_number} does not match the header column count.",
                )
            rows.append(dict(zip(headers, values)))
            if len(rows) > MAX_CSV_ROWS:
                raise APIError(
                    400,
                    "invalid_csv",
                    f"CSV files must contain no more than {MAX_CSV_ROWS} data rows.",
                )
    except csv.Error as error:
        raise APIError(400, "invalid_csv", "The uploaded file is not valid CSV.") from error

    return {
        "filename": filename,
        "columns": headers,
        "rows": rows,
    }

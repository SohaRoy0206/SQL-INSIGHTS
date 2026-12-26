# SQL Insights Flask backend

This API foundation is separate from the existing static frontend. It uses Flask
Blueprints (routes) and a `DatabaseService` boundary so the Oracle connection
can be integrated with the database teammate's agreed connection contract.

Oracle credentials are not configured here. No connection is opened, and
database-dependent endpoints return HTTP 503 with
`database_integration_pending` until the service is implemented and configured.
The `oracledb` package is listed as a dependency for that future integration.

## Run in VS Code on Windows

Open the outer `SQL-Insights-updated` folder in VS Code, then run these commands
in a PowerShell terminal:

```powershell
cd .\backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

If PowerShell blocks virtual-environment activation, use a process-only policy
for that terminal and activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

Keep the Flask terminal running. In a second VS Code terminal, test the status
endpoint:

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/status | ConvertTo-Json -Depth 5
```

The status endpoint reports that the API is ready and Oracle is pending. It does
not imply that a database connection exists. The frontend's VS Code Live Server origins on ports 5500 and 5503 are allowed
by default. Override allowed origins with a comma-separated environment variable:

```powershell
$env:SQL_INSIGHTS_CORS_ORIGINS = "http://localhost:5503,http://127.0.0.1:5503"
```

## API endpoints

All endpoints are under `/api`. Successful responses use `{"data": ...}` and
errors use `{"error":{"code":"...","message":"..."}}`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/status` | API and Oracle integration status |
| POST | `/api/auth/register` | Validate and hash password, then request persistent user creation |
| POST | `/api/auth/login` | Verify password against stored hash and establish session |
| GET | `/api/auth/session` | Read the current signed-cookie session |
| POST | `/api/auth/logout` | Clear the current session cookie; no database required |
| GET | `/api/datasets` | List the authenticated user's datasets |
| GET | `/api/datasets/<dataset_id>/tables` | Inspect tables after authenticated ownership scoping |
| POST | `/api/datasets/upload` | Validate and delegate an authenticated multipart CSV upload (`file` field) |
| POST | `/api/query` | Authenticated, read-only `SELECT` query |
| POST | `/api/insights` | Request data summary and column statistics |
| POST | `/api/visualizations` | Request chart-ready data |
| GET | `/api/history` | Retrieve query history (`limit` and `offset` supported) |
| GET | `/api/history/stats` | Retrieve execution statistics |
| GET | `/api/schema` | Retrieve tables, columns, keys, and relationships |
| GET | `/api/queries` | List saved queries |
| POST | `/api/queries` | Validate and save a read-only query |
| DELETE | `/api/queries/<query_id>` | Delete a saved query |

## Dataset API contract

All three dataset routes require an authenticated session. The route obtains
`user_id` from the signed session and passes it to the database service; a
frontend-supplied owner ID is never accepted. Oracle integration must filter
dataset listing by that user and verify ownership before returning tables or
accepting an upload.

`GET /api/datasets` returns the usual `data` envelope containing an array of
dataset objects with `dataset_id`, `dataset_name`, `source_type`, and
`created_at` (matching the existing frontend model). The optional
`owner_user_id` is not used by the browser.
`GET /api/datasets/<dataset_id>/tables` returns a `data` array with
`table_id`, `dataset_id`, `table_name`, and `row_count`. Both currently return
HTTP 503 because the database service is pending; the frontend validates these
shapes rather than inventing records.

`POST /api/datasets/upload` accepts `multipart/form-data` with a single `file`
field containing a CSV file. The backend validates UTF-8, headers, duplicate
columns, row widths, and size (2 MB, 100,000 rows, 500 columns maximum) before
passing parsed `filename`, `columns`, and `rows`, plus the session-derived
`user_id`, to the database service. Its successful result fields remain
undefined until Oracle integration; the current stub returns HTTP 503.

## Dashboard and schema contracts

The dashboard uses authenticated `GET /api/datasets`,
`GET /api/datasets/<dataset_id>/tables`, `GET /api/queries`, and
`GET /api/history/stats` responses. It counts the returned datasets, tables, and
saved queries; table totals are collected from each dataset's table endpoint.
The history stats `data` object uses `total_executions`,
`average_execution_time_ms`, and `total_rows_returned`. It may also include
`successful_executions` and `failed_executions` for the execution-status chart.
The dashboard requests up to five recent entries from `/api/history` for its
recent-query panel. Missing optional statistics are shown as unavailable, not
computed from partial demo/history data.

`GET /api/schema` requires an authenticated session and accepts an optional
`table` query parameter. The route passes the session-derived `user_id` to
`DatabaseService.get_schema`; the Oracle service must scope the returned
metadata to that user. Its `data` object uses `tables`, each containing
`table_name` and `columns` (`column_name`, optional `data_type`, `nullable`,
`is_primary_key`, and `is_foreign_key`), plus optional `relationships` entries
with `from_table`, `from_column`, `to_table`, and `to_column`; `constraint_name`
is optional. An absent relationships field means metadata was not supplied,
while an empty array means the service reported no relationships. The schema
page also reads datasets and tables from the authenticated endpoints above.

These routes return HTTP 401 without a session and HTTP 503 while Oracle
integration is pending. Dataset counts, schema details, and relationships are
never substituted with local samples in backend mode.

## SQL playground contract

`POST /api/query` requires an authenticated session and a JSON object containing
only the required `sql` string. The route applies the existing one-statement,
read-only SELECT validator and passes the session-derived `user_id` with the
SQL to `DatabaseService.execute_select`. The selected table is expressed in the
SQL statement; the endpoint has no separate dataset/table context fields.
Oracle integration must authorize the referenced data for that user rather
than trusting client-supplied context.

The expected successful `data` result is `{"cols":["..."],"rows":[[...]]}`.
`execution_time_ms` and `rows_returned` may also be supplied. Error responses
retain the standard error envelope; invalid or disallowed SQL returns HTTP 400,
unauthenticated requests return HTTP 401, and pending Oracle integration returns
HTTP 503. The current database service always returns 503, so no successful
backend result is available yet.

## Smart insights and visualization contracts

`POST /api/insights` requires an authenticated session and a JSON object with a
`table` string (maximum 128 characters). The route passes the session-derived
`user_id` and table name to `DatabaseService.generate_insights`; Oracle
integration must verify that the table belongs to or is accessible by that
user. A successful `data` object may contain `table`, `total_rows`,
`total_columns`, `missing_values`, `duplicate_rows`, and a `columns` array.
Column entries use `column_name` and may include `data_type`, `missing_values`,
`distinct_values`, `average`, `minimum`, and `maximum`. Metrics are optional
when the source cannot calculate them; do not fill missing metrics with
estimates.

`POST /api/visualizations` also requires an authenticated session. Its JSON
request fields are `table`, `x_column`, `y_column`, and optional `aggregation`
(default `none`; allowed values are `none`, `sum`, `average`, `count`,
`minimum`, and `maximum`). The route passes `user_id` from the signed session
and must not trust ownership information from the request. The expected
chart-ready `data` shape is `{"labels":["..."],"datasets":[{"label":"...","data":[1]}]}`;
each dataset's values correspond positionally to `labels`. The browser applies
the user's selected Chart.js type (`bar`, `line`, `pie`, or `doughnut`) to this
data. The service must validate table/column access and calculate aggregations
for the authenticated user.

Both routes return HTTP 401 without a session and HTTP 503 while Oracle
integration is pending. `DatabaseService.generate_insights` and
`DatabaseService.visualization_data` remain stubs; no Oracle results are
generated by this milestone. The frontend's **Use demo insights** and
**Preview demo data** actions use local sample rows only and are separate from
these endpoints. Table and column suggestions in the chart form are demo
metadata; users may enter their own names, and the backend must validate them.

## Saved queries and history contracts

All `/api/queries` and `/api/history` routes (including `/api/history/stats`)
require a signed-in session. Routes pass the session-derived `user_id` to the
database service; they do not accept a client-supplied owner ID. Oracle
integration must scope list/history/statistics operations to that user and
verify saved-query ownership before deletion.

`GET /api/queries` returns a `data` array of saved-query objects with
`query_id`, `query_name`, and `sql_text`; `dataset_id` and `created_at` are
optional. `POST /api/queries` accepts exactly the required `query_name` and
`sql` strings, validates the SQL as one read-only SELECT, and returns HTTP 201
with the saved object. `DELETE /api/queries/<query_id>` accepts only a positive
integer identifier. The current service methods return HTTP 503 while Oracle
storage is pending; no save or delete is reported as successful.

`GET /api/history` accepts `limit` (default 50, maximum 200) and `offset`
(default 0). Its `data` is an array with available execution fields such as
`execution_id`, `query_id`, `execution_status`, `execution_time_ms`,
`rows_returned`, and `executed_at`. `sql_text` is optional: the UI can rerun a
history item only when the service actually returns its SQL text. The history
schema does not itself provide a SQL-text field, so coordinate a safe join to
the user's saved query if rerunnable text is required; never synthesize it.
`GET /api/history/stats` is also user-scoped. Both history routes currently
return HTTP 503 because Oracle integration is pending.

Unauthenticated requests receive HTTP 401 and all errors use
`{"error":{"code":"...","message":"..."}}`. The frontend's demo-mode actions
are separate browser-only data paths and are never treated as API results.

## Authentication contract

All auth requests and responses use the shared JSON envelope. Registration
requires `{"username":"...","email":"...","password":"..."}`. Usernames are
1–50 characters, emails are validated and lowercased, and passwords are
8–128 characters. A successful registration returns HTTP 201 with
`{"data":{"user":{"id":1,"username":"...","email":"..."}}}`. It does not
automatically log the user in.

Login requires `{"email":"...","password":"..."}` and returns HTTP 200 with
the same public `user` object. The response sets a Flask signed session cookie.
`GET /api/auth/session` returns
`{"data":{"authenticated":true,"user":{...}}}` or
`{"data":{"authenticated":false,"user":null}}`. Logout is idempotent and
returns `{"data":{"logged_out":true}}`, clearing the cookie.

Validation errors return HTTP 400 (`invalid_request`), incorrect or unknown
credentials return HTTP 401 (`invalid_credentials`), duplicate email addresses
must return HTTP 409 (`email_already_registered`), and unavailable Oracle
storage returns HTTP 503 (`database_integration_pending`). All errors have the
shape `{"error":{"code":"...","message":"..."}}`. Password hashes and raw
passwords are never included in API responses.

The session strategy is a signed, HttpOnly, SameSite=Lax cookie with a 30-minute
permanent-session lifetime. The cookie contains only public identity fields;
it is signed, not encrypted. Local development generates an ephemeral signing
key when `SQL_INSIGHTS_SECRET_KEY` is unset, so sessions do not survive a Flask
restart. Production must set a stable, high-entropy `SQL_INSIGHTS_SECRET_KEY`
outside source control and enable HTTPS with `SQL_INSIGHTS_COOKIE_SECURE=true`.
The frontend sends cookies with API requests and Flask CORS allows credentials
for the configured Live Server origins. This signed-cookie approach does not
support server-side revocation of a copied cookie before expiry.

The playground rejects non-`SELECT` statements, multiple statements, and
write/DDL keywords before reaching the database service. This syntax check is a
guardrail, not a replacement for connecting with a least-privilege Oracle
account; Oracle permissions and the final SQL execution policy must be agreed
with the database teammate.

## Oracle integration still required

Coordinate with the database teammate on the existing user schema and its
column names; this milestone does not create or change a schema. Implement these
methods in `services/database.py` using bound SQL parameters and transactions:

1. `register_user(username, email, password_hash)` inserts a user and returns a
   mapping with `user_id`, `username`, and `email`. Store the supplied Werkzeug
   hash, never the plaintext password. Enforce unique normalized email addresses
   and raise `APIError(409, "email_already_registered", ...)` for duplicates.
2. `find_user_by_email(email)` returns `None` when absent or a mapping with
   `user_id`, `username`, `email`, and `password_hash`.
3. Keep `DatabaseService` returning the structured 503 while those operations
   are not configured. Do not add a production fallback user, fake records, or
   plaintext password storage.

Logout only clears the signed Flask cookie and requires no Oracle operation.
Configure credentials outside source control, map Oracle failures to safe API
errors, and test against the agreed Oracle environment. Do not report
registration, login, or database connectivity success until persistent user
storage and authentication have been tested.

The dashboard calls `/api/status`. Login and registration call the auth API and
show the database-pending response without reporting success; each has an
explicit demo-mode path. The dataset page checks the auth session before making
dataset requests and retains its local demo preview. The SQL playground submits
queries to `/api/query` and provides a clearly labeled, separate local demo
runner. Saved queries and query history use their authenticated API routes and
offer separate browser-only demo views. Smart insights and visualizations call
their authenticated APIs and retain separately labeled local demo actions.
Dashboard statistics and Schema Explorer use authenticated dataset, table,
history, saved-query, and schema endpoints, with explicit browser-only demo
views. No Oracle-backed data is available until the service methods are
implemented.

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
| POST | `/api/auth/register` | Validate registration and delegate to the database service |
| POST | `/api/auth/login` | Validate login and delegate to the database service |
| POST | `/api/auth/logout` | Delegate logout to the database service |
| GET | `/api/datasets` | List datasets |
| GET | `/api/datasets/<dataset_id>/tables` | Inspect tables in a dataset |
| POST | `/api/datasets/upload` | Validate and delegate a multipart CSV upload (`file` field) |
| POST | `/api/query` | Validate and delegate one read-only `SELECT` query |
| POST | `/api/insights` | Request data summary and column statistics |
| POST | `/api/visualizations` | Request chart-ready data |
| GET | `/api/history` | Retrieve query history (`limit` and `offset` supported) |
| GET | `/api/history/stats` | Retrieve execution statistics |
| GET | `/api/schema` | Retrieve tables, columns, keys, and relationships |
| GET | `/api/queries` | List saved queries |
| POST | `/api/queries` | Validate and save a read-only query |
| DELETE | `/api/queries/<query_id>` | Delete a saved query |

The playground rejects non-`SELECT` statements, multiple statements, and
write/DDL keywords before reaching the database service. This syntax check is a
guardrail, not a replacement for connecting with a least-privilege Oracle
account; Oracle permissions and the final SQL execution policy must be agreed
with the database teammate.

## Oracle integration still required

Coordinate and document the connection interface with the database teammate
before implementing it. Then configure credentials outside source control,
implement the operations in `services/database.py`, map Oracle errors to safe
API errors, and test the integration against the agreed Oracle environment.
Do not report query success or connected status until a real connection and
operation have been tested.

The existing frontend remains demo-only and is not wired to these APIs.

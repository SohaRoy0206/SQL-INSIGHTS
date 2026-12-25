# SQL Insights

SQL Insights is a student DBMS project with a static HTML/CSS/JavaScript
frontend, a Flask API foundation, and a reserved location for agreed Oracle
database artifacts.

## Project layout

- `frontend/` contains the existing demo UI. Its SQL playground, datasets,
  history, and saved queries still use browser-side demo data.
- `backend/` contains the Flask API, request validation, tests, and the
  Oracle-facing service boundary. Database operations return a pending response
  until the integration contract is implemented.
- `database/` is reserved for SQL scripts and schema documentation coordinated
  with the database teammate. Do not store credentials here.

## Run locally on Windows

Start the backend from a VS Code PowerShell terminal:

```powershell
cd .\backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

Open `frontend/index.html` with VS Code Live Server. The workspace currently
configures Live Server to use port 5503; the backend allows that local origin.
Check backend readiness in a second terminal:

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/status | ConvertTo-Json -Depth 5
```

See [backend/README.md](./backend/README.md) for the API routes and Oracle
integration boundary. No Oracle connection or credentials are configured.

# SQL Insights (frontend)

## Run frontend and Flask together

Open the outer project folder in VS Code. In the first PowerShell terminal,
start the Flask backend:

```powershell
cd .\backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

For subsequent runs, activate the existing environment and start Flask:

```powershell
cd .\backend
.\.venv\Scripts\Activate.ps1
python app.py
```

In VS Code, open `frontend\index.html` and select **Go Live** in the status
bar (or right-click the file and select **Open with Live Server**). The workspace
configures Live Server to use port `5503`; open
`http://127.0.0.1:5503/frontend/pages/dashboard.html` to view the dashboard.
An internet connection is needed for the frontend CDN libraries.

The dashboard checks Flask at `http://127.0.0.1:5000/api/status`. Its Flask and
Oracle badges report separate states; Oracle remains pending until the database
integration is configured. Dashboard statistics and Schema Explorer load from
authenticated Flask endpoints when available; each retains a separate,
clearly labeled browser-demo view.

Login and registration submit to the Flask auth API. Until Oracle user storage
is implemented, those requests return a visible integration-pending error and
do not sign a user in. Use **Continue in demo mode** to open the existing
demo-backed dashboard without creating or claiming an authenticated account.
When a real login succeeds, authentication is carried by the Flask HttpOnly
session cookie, not by localStorage.

The datasets page checks the signed auth session before requesting backend
datasets. Until Oracle storage is available, the backend reports integration
pending and the existing demo datasets and browser-only CSV preview remain
usable. Upload requires an authenticated session and a working backend.

The SQL playground sends its SQL statement to the authenticated
`POST /api/query` endpoint. Backend errors are shown explicitly; **Run in demo
mode** runs only against the browser's sample tables and never represents an
Oracle query.

Saved queries load from `/api/queries`; the playground can save a named query
to the backend, and the saved page can view, open, and delete returned items.
Query history loads from `/api/history` and can load returned SQL text into the
playground when the API supplies it. Both pages have explicit demo-mode actions;
their browser-only samples are not API or Oracle records. The endpoints require
an authenticated session and currently return the structured pending response
until Oracle storage is implemented.

Smart Insights sends the selected table to `POST /api/insights` and displays
only metrics returned by Flask. Visualizations sends the selected table,
columns, and aggregation to `POST /api/visualizations`, then renders the
returned chart-ready data with Chart.js using the selected chart type. Both
pages offer distinct demo actions that calculate or chart browser sample rows;
table/column suggestions are demo metadata, not a live Oracle schema. These
backend endpoints require an authenticated session and return an Oracle-pending
response until the database service is implemented.

The dashboard aggregates authenticated dataset/table counts, saved-query
counts, and history statistics from the existing APIs. Schema Explorer loads
datasets and tables plus column/key/relationship metadata from `/api/schema`.
Both show authentication, loading, empty, error, and Oracle-pending states.
Schema and relationship details are displayed only when the backend supplies
them; the demo ER diagram is explicitly browser-only.

To check the API directly from a separate PowerShell terminal:

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/status | ConvertTo-Json -Depth 5
```

The dashboard checks the API when it loads; reload it after starting Flask. If
the direct status request works but the dashboard says Flask is offline, restart
Flask with both Live Server origins allowed in that terminal:

```powershell
$env:SQL_INSIGHTS_CORS_ORIGINS = "http://localhost:5503,http://127.0.0.1:5503"
python app.py
```

## Structure
- `js/data.js` shared demo data and SELECT engine
- `js/app.js` shared layout, table, chart and auth helpers
- `js/api.js` reusable Flask JSON API client
- `js/pages.js` one function per page
- `css/style.css` theme; `pages/` page files; `assets/` your images

## Oracle integration

Oracle is not connected by this frontend milestone. Coordinate the connection
interface with the database teammate before wiring individual modules. Keep
credentials on the server and preserve the read-only SQL restrictions.
The login and registration pages are API-integrated but require persistent
Oracle user storage for real authentication; demo mode remains separately
available. Dataset API requests also require that session and Oracle storage.
The SQL playground, saved-query, query-history, insights, and visualization
APIs require the same session and Oracle services.

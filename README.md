# SQL Insights (frontend)
## Run
1. Unzip and open the `SQL-Insights` folder in VS Code.
2. Install the "Live Server" extension (Ritwick Dey).
3. Right-click `index.html` > Open with Live Server. An internet connection is needed for the CDN libraries.

## Structure
- `js/data.js` shared demo data and SELECT engine
- `js/app.js` shared layout, table, chart and auth helpers
- `js/pages.js` one function per page
- `css/style.css` theme; `pages/` page files; `assets/` your images

## Connecting Oracle later
Add a PHP endpoint that validates a read-only SELECT, runs it on Oracle and returns `{cols, rows}`; call it in place of `demoRun` in `js/data.js`. Keep database credentials on the server.
Login is a demo and protects nothing.

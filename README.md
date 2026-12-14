# Smart Performance Analytics Tool

A web-based academic management tool for teachers: manage students, assessments,
marks and attendance, then see rankings, analytics and print-ready reports.
Built with a **Java** backend (JDK `HttpServer` + JDBC), a **MySQL** database and a
dependency-free HTML/CSS/JavaScript frontend.

The application opens **directly on the dashboard**. No sign-in is required to use any feature.

## Quick start (Windows)

1. Install a **JDK (17 or newer)** and **MySQL 8**.
2. Import the schema: run `backend/schema.sql` in MySQL Workbench (or `mysql -u root -p < backend/schema.sql`).
3. *Only if your MySQL does not use user `root` with an empty password:* copy `config.example.bat` to `config.bat` and put your database URL, user and password in it. `run.bat` loads it automatically. Nothing is hard-coded in the source.
4. Double-click **`run.bat`**. It compiles the backend, starts the server and opens http://localhost:8787.

Linux / macOS: `./run.sh` (set `SP_DB_URL`, `SP_DB_USER`, `SP_DB_PASSWORD` in the environment, or in a `config.sh` file).

### Settings (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `SP_DB_URL` | `jdbc:mysql://localhost:3306/smart_performance` | JDBC connection URL |
| `SP_DB_USER` | `root` | Database user |
| `SP_DB_PASSWORD` | *(empty)* | Database password |
| `SP_PORT` | `8787` | Web port |
| `SP_HOST` | `127.0.0.1` | Set to `0.0.0.0` to let other computers on the network open the app. By default only your own computer can. |

### Upgrading an existing database
Nothing to do. On start-up the server adds three timestamp columns (`students.created_at`,
`results.recorded_at`, `attendance.marked_at`) if they are missing, and prints
`Database upgraded: ...` once. Existing data is preserved. These columns power the
*Recent activities* feed.

## Features

**Dashboard** - total students, total assessments, average performance, attendance %,
top performing students, recent activities, performance overview (by assessment / by subject),
grade distribution, and quick-action buttons. All figures are read from MySQL.

**Students** - add, edit, delete (with confirmation), search by name / email / ID, filter by section,
sort by name, ID, average or attendance, CSV export, and a detailed profile page (rank, grade,
subject-wise performance against the class, attendance breakdown, all results, printable).

**Assessments & Marks** - create/edit/delete assessments; enter marks for the whole class in one grid.
Percentage and grade update as you type, invalid values (negative, above maximum, not a number) are flagged,
and only changed rows are saved.

**Attendance** - class register: pick subject and date, mark Present / Late / Absent per student (or
*Mark all present*), existing records pre-fill automatically. A *Records* tab offers search, subject / status /
date-range filters, pagination, delete and CSV export.

**Analytics** - top-10 ranking, student comparison (choose up to 4 students against the class average),
subject-wise performance, grade distribution, performance trend across assessments, attendance by subject,
attendance status split, daily attendance trend and the complete ranking. Every chart is built from live database data.

**Reports** - summary, ranking, subject-wise, attendance and marks-sheet reports; filter by section;
**Export CSV** for each (Excel-safe, formula-injection protected); **Print report** produces a clean A4 layout
without navigation chrome.

**Design** - forest green / sage / ivory / champagne theme, light and dark mode, responsive (desktop, tablet, phone),
animated particle background, staged card reveals, count-up statistics, animated progress bars and charts.
All motion is switched off automatically for users who enable *reduce motion* in their operating system.

### Grades
`A+` >= 90, `A` >= 80, `B` >= 70, `C` >= 60, `D` >= 50, otherwise `F` (percentage of maximum marks).
A student's overall average is the mean of their assessment percentages. Late attendance counts as attended.

## Optional accounts

Use the **profile menu** (top right) to *Sign in* or *Create account*. Accounts are entirely optional:
guests can use every feature, and the app never redirects to a login page. Signing in only personalises the
greeting and the "prepared by" line on reports.

- Passwords are stored as salted PBKDF2-HMAC-SHA256 hashes; sessions use an HttpOnly, SameSite=Strict cookie.
- No default account exists. 5 wrong passwords pause that user's sign-in for 60 seconds.
- If the `users` table cannot be created, accounts are simply hidden and the rest of the app is unaffected.
- The data pages are deliberately open (the server listens on your own computer only by default). If you open it to a
  network with `SP_HOST`, put it behind HTTPS and add access control first.

## Project structure

```
backend/
  schema.sql                 MySQL schema (re-runnable)
  lib/                       MySQL Connector/J, Protocol Buffers
  src/
    SmartPerformanceServer   HTTP server, REST routes, input validation, static files
    JdbcRepository           All SQL (prepared statements only), schema upgrade, analytics queries
    AuthService              Optional accounts: hashing, sessions, throttling
    AnalyticsService         Grade bands
    Student / Assessment / Result / Attendance   Data classes + JSON
frontend/
  index.html                 Application shell, icons, dialogs
  css/style.css              Design system, components, dark mode, print, responsive
  js/core.js                 State, API client, router, helpers, animations, CSV
  js/charts.js               SVG/HTML chart library (no dependencies)
  js/background.js           Animated particle canvas
  js/dashboard.js students.js assessments.js attendance.js analytics.js reports.js
  js/auth.js                 Optional sign in / create account
  js/main.js                 Start-up (always opens the dashboard)
run.bat / run.sh             Compile and launch
config.example.bat           Template for database settings
```

## REST API

| Route | Methods |
|---|---|
| `/api/students`, `/api/students/{id}` | GET, POST / PUT, DELETE |
| `/api/assessments`, `/api/assessments/{id}` | GET, POST / PUT, DELETE |
| `/api/results` | GET, POST (upsert), DELETE |
| `/api/attendance` | GET, POST (upsert), DELETE |
| `/api/analytics` | GET (summary, rankings, subjects, grade distribution, trends, attendance) |
| `/api/activity` | GET (latest changes) |
| `/api/health` | GET (database connectivity) |
| `/api/auth/register`, `/login`, `/logout`, `/me` | POST, POST, POST, GET (optional accounts) |

## Database model

`students` (id, name, email, section, created_at) - `assessments` (id, title, subject, max_marks) -
`results` (student_id, assessment_id, marks, recorded_at; one mark per student and assessment) -
`attendance` (student_id, subject, date, status, marked_at; one status per student, subject and date) -
`users` (optional accounts). Foreign keys cascade: deleting a student removes their marks and attendance;
deleting an assessment removes its marks. Every query uses `PreparedStatement`.

## Troubleshooting

- **"Could not connect to MySQL"** in the console: MySQL is not running, `schema.sql` was not imported, or the
  user / password in `config.bat` is wrong.
- **Page shows "Could not load your data"**: the Java server is not running - start `run.bat` and press *Try again*.
- **Port already in use**: set `SP_PORT` to another number.
- **Compilation failed**: a JDK (not just a JRE) must be installed and on the PATH.

## Bundled libraries
MySQL Connector/J 9.5.0 (GPL v2 with Universal FOSS Exception) and Protocol Buffers Java 4.31.1 (Apache License 2.0).
The frontend uses no libraries; fonts (DM Sans, Manrope) load from Google Fonts when online and fall back to system fonts offline.

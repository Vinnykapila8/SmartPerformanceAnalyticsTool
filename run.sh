#!/usr/bin/env sh
# Linux / macOS launcher. Optional settings: export SP_DB_URL, SP_DB_USER, SP_DB_PASSWORD, SP_PORT first.
cd "$(dirname "$0")" || exit 1
[ -f config.sh ] && . ./config.sh
ls backend/lib/*.jar >/dev/null 2>&1 || { echo "Place the MySQL Connector/J JAR in backend/lib first."; exit 1; }
mkdir -p backend/out
javac -cp "backend/lib/*" -d backend/out backend/src/*.java || exit 1
echo "Starting Smart Performance Analytics at http://localhost:${SP_PORT:-8787}"
exec java -cp "backend/out:backend/lib/*" SmartPerformanceServer

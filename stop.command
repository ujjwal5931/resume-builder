#!/bin/bash
# Double-click to stop the Resume Builder backend and frontend.
cd "$(dirname "$0")" || exit 1
LOGS="$(pwd)/run-logs"
[ -f "$LOGS/backend.pid" ] && kill "$(cat "$LOGS/backend.pid")" 2>/dev/null
[ -f "$LOGS/frontend.pid" ] && kill "$(cat "$LOGS/frontend.pid")" 2>/dev/null
lsof -ti tcp:8080 | xargs kill 2>/dev/null
lsof -ti tcp:5173 | xargs kill 2>/dev/null
rm -f "$LOGS/backend.pid" "$LOGS/frontend.pid"
echo "Resume Builder stopped."

#!/bin/bash
# Double-click this file in Finder to start Resume Builder.
# It checks your tools, starts MongoDB (if installed with Homebrew), the Spring Boot
# backend and the React frontend, then opens the app in your browser.

cd "$(dirname "$0")" || exit 1
ROOT="$(pwd)"
LOGS="$ROOT/run-logs"
mkdir -p "$LOGS"
STATUS="$LOGS/status.txt"
: > "$STATUS"

say() { echo "$1"; echo "$1" >> "$STATUS"; }

# Homebrew paths (Apple Silicon + Intel)
[ -x /opt/homebrew/bin/brew ] && eval "$(/opt/homebrew/bin/brew shellenv)"
[ -x /usr/local/bin/brew ] && eval "$(/usr/local/bin/brew shellenv)"

say "=== Resume Builder launcher: $(date) ==="

# ---------- Java 21 ----------
if [ -x /usr/libexec/java_home ] && /usr/libexec/java_home -v 21+ >/dev/null 2>&1; then
  export JAVA_HOME="$(/usr/libexec/java_home -v 21+)"
elif [ -d /opt/homebrew/opt/openjdk@21 ]; then
  export JAVA_HOME="/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home"
elif [ -d /opt/homebrew/opt/openjdk ]; then
  export JAVA_HOME="/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home"
fi
[ -n "$JAVA_HOME" ] && export PATH="$JAVA_HOME/bin:$PATH"

JAVA_VER=$(java -version 2>&1 | head -1)
say "java:  ${JAVA_VER:-NOT FOUND}"
say "node:  $(node -v 2>/dev/null || echo NOT FOUND)"
say "npm:   $(npm -v 2>/dev/null || echo NOT FOUND)"
say "brew:  $(brew --version 2>/dev/null | head -1 || echo NOT FOUND)"
say "mongod: $(command -v mongod || echo NOT FOUND)"

MAJOR=$(java -version 2>&1 | head -1 | sed -E 's/.*version "([0-9]+).*/\1/')
MISSING=""
if [ -z "$MAJOR" ] || [ "$MAJOR" -lt 21 ] 2>/dev/null; then MISSING="$MISSING java21"; fi
command -v node >/dev/null || MISSING="$MISSING node"

if [ -n "$MISSING" ]; then
  say "MISSING:$MISSING"
  say "Install with:  brew install openjdk@21 node"
  echo; read -n 1 -s -r -p "Press any key to close..."
  exit 1
fi

# ---------- Backend settings ----------
if [ -f "$ROOT/resumebuilderapi/backend.env" ]; then
  set -a; source "$ROOT/resumebuilderapi/backend.env"; set +a
  say "Loaded resumebuilderapi/backend.env"
else
  say "No backend.env found - running with defaults (email, image upload and payments are off)"
fi

# ---------- MongoDB ----------
MONGO_URI="${MONGODB_URI:-mongodb://localhost:27017/resumebuilder}"
if [[ "$MONGO_URI" == mongodb://localhost* || "$MONGO_URI" == mongodb://127.0.0.1* ]]; then
  if ! nc -z localhost 27017 2>/dev/null; then
    if ! brew list mongodb-community >/dev/null 2>&1; then
      say "Installing MongoDB with Homebrew (one time, a few minutes)..."
      brew tap mongodb/brew >> "$LOGS/mongo.log" 2>&1
      brew trust mongodb/brew >> "$LOGS/mongo.log" 2>&1
      brew install mongodb-community 2>&1 | tee -a "$LOGS/mongo.log"
    fi
    if brew list mongodb-community >/dev/null 2>&1; then
      say "Starting MongoDB with brew services..."
      brew services start mongodb-community >> "$LOGS/mongo.log" 2>&1
      sleep 6
    fi
  fi
  if nc -z localhost 27017 2>/dev/null; then
    say "MongoDB: running on localhost:27017"
  else
    say "MONGO_DOWN: MongoDB is not running on localhost:27017."
    say "Install it:  brew tap mongodb/brew && brew install mongodb-community"
    say "Or put an Atlas URI in resumebuilderapi/backend.env (MONGODB_URI=...)"
    echo; read -n 1 -s -r -p "Press any key to close..."
    exit 1
  fi
else
  say "MongoDB: using remote URI from backend.env"
fi

# ---------- Stop old copies ----------
[ -f "$LOGS/backend.pid" ] && kill "$(cat "$LOGS/backend.pid")" 2>/dev/null
[ -f "$LOGS/frontend.pid" ] && kill "$(cat "$LOGS/frontend.pid")" 2>/dev/null
lsof -ti tcp:8080 | xargs kill 2>/dev/null
lsof -ti tcp:5173 | xargs kill 2>/dev/null
# wait (max 40s) until the old servers have really let go of their ports
w=0
while { lsof -ti tcp:8080 >/dev/null || lsof -ti tcp:5173 >/dev/null; } && [ $w -lt 40 ]; do sleep 1; w=$((w+1)); done

# ---------- Backend ----------
say "Starting backend (first run downloads Maven + libraries, can take a few minutes)..."
cd "$ROOT/resumebuilderapi" || exit 1
chmod +x mvnw
nohup ./mvnw -q spring-boot:run > "$LOGS/backend.log" 2>&1 &
echo $! > "$LOGS/backend.pid"

# ---------- Frontend ----------
cd "$ROOT/resumebuilder-client" || exit 1
if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  say "Installing frontend packages (npm install)..."
  npm install > "$LOGS/npm-install.log" 2>&1 || { say "NPM_FAILED: see run-logs/npm-install.log"; exit 1; }
fi
nohup npm run dev -- --port 5173 > "$LOGS/frontend.log" 2>&1 &
echo $! > "$LOGS/frontend.pid"

# ---------- Wait until both are up ----------
say "Waiting for backend on :8080 ..."
i=0
while [ $i -lt 240 ]; do
  if nc -z localhost 8080 2>/dev/null; then break; fi
  if grep -q "BUILD FAILURE\|APPLICATION FAILED TO START\|^\[ERROR\]" "$LOGS/backend.log" 2>/dev/null; then
    say "BACKEND_FAILED: see run-logs/backend.log"; tail -30 "$LOGS/backend.log"
    echo; read -n 1 -s -r -p "Press any key to close..."; exit 1
  fi
  sleep 2; i=$((i+1))
done

if nc -z localhost 8080 2>/dev/null; then say "Backend: running on http://localhost:8080"; else say "BACKEND_TIMEOUT: see run-logs/backend.log"; fi
if nc -z localhost 5173 2>/dev/null; then say "Frontend: running on http://localhost:5173"; fi

say "READY"
open "http://localhost:5173"

echo
echo "Resume Builder is running. Logs are in run-logs/."
echo "Tip: without email set up, the verification link is printed in run-logs/backend.log"
echo "To stop everything, double-click stop.command."

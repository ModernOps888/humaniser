#!/usr/bin/env bash
set -e
echo "============================================================================"
echo "  HUMANISER v2.6 — 100% Client-Side AI Text Humanizer & Detector"
echo "  Serving at http://127.0.0.1:3000"
echo "============================================================================"
if command -v python3 >/dev/null 2>&1; then
  python3 -m http.server 3000 --bind 127.0.0.1
elif command -v python >/dev/null 2>&1; then
  python -m http.server 3000 --bind 127.0.0.1
elif command -v node >/dev/null 2>&1; then
  npm start
else
  echo "Please install Python 3 or Node.js to serve ES modules locally."
  exit 1
fi

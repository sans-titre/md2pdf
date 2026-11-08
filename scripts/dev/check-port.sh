#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Docker reports a taken port with an unreadable error, so check it beforehand.
set -euo pipefail
port="${1:?usage: check-port.sh <port>}"

in_use=""
if command -v ss > /dev/null 2>&1; then
  [ -n "$(ss -ltnH "sport = :${port}" 2>/dev/null)" ] && in_use=1
elif (exec 3<> "/dev/tcp/127.0.0.1/${port}") 2>/dev/null; then
  exec 3>&- 2>/dev/null || true
  in_use=1
fi

if [ -n "$in_use" ]; then
  cat >&2 <<MSG
✗ Port ${port} is already in use.
  The installed Tampon app may be running on it.
  Stop it, or use another port: make up HOST_PORT=3100
MSG
  exit 1
fi

echo "✓ Port ${port} is free"

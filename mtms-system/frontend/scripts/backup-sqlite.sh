#!/usr/bin/env bash
set -euo pipefail
STAMP=$(date +%Y%m%d_%H%M%S)
mkdir -p ../../backend/data/backups
cp ../../backend/data/mtms.db "../../backend/data/backups/mtms_${STAMP}.db"
echo "Backup saved to backend/data/backups/mtms_${STAMP}.db"

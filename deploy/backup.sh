#!/bin/sh
# Резервная копия SQLite и загруженных файлов.
# Установка:
#   sudo cp deploy/backup.sh /usr/local/bin/icmc-backup
#   sudo chmod 750 /usr/local/bin/icmc-backup
# Cron (каждый день в 03:15):
#   15 3 * * * /usr/local/bin/icmc-backup >> /var/log/icmc-backup.log 2>&1

set -eu

APP_DIR="${APP_DIR:-/opt/icmc-lms}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d-%H%M)"

mkdir -p "$BACKUP_DIR"

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "$APP_DIR/data/lms.db" ".backup '$BACKUP_DIR/lms-$STAMP.db'"
else
  cp "$APP_DIR/data/lms.db" "$BACKUP_DIR/lms-$STAMP.db"
fi

if [ -d "$APP_DIR/data/uploads" ]; then
  tar czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" -C "$APP_DIR/data" uploads
fi

find "$BACKUP_DIR" -type f -mtime "+$KEEP_DAYS" -delete

echo "ICMC backup complete: $BACKUP_DIR ($STAMP)"

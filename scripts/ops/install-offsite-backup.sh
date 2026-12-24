#!/usr/bin/env bash
# Run as root after configuring /etc/para-backup/r2.env and age-recipient.txt.
set -euo pipefail

if [ "$EUID" -ne 0 ]; then
  echo "run this installer as root" >&2
  exit 1
fi

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE=/etc/para-backup/r2.env
RECIPIENT_FILE=/etc/para-backup/age-recipient.txt

for command in age rclone systemctl; do
  command -v "$command" >/dev/null || {
    echo "required command not found: $command" >&2
    exit 1
  }
done

for unit in para-db-backup.service para-db-backup.timer; do
  systemctl cat "$unit" >/dev/null 2>&1 || {
    echo "required systemd unit not found: $unit" >&2
    exit 1
  }
done

if [ ! -f "$ENV_FILE" ] || [ -L "$ENV_FILE" ] || [ ! -r "$ENV_FILE" ]; then
  echo "$ENV_FILE not found; configure it from scripts/ops/r2.env.example" >&2
  exit 1
fi
if [ ! -f "$RECIPIENT_FILE" ] || [ -L "$RECIPIENT_FILE" ] || [ ! -r "$RECIPIENT_FILE" ]; then
  echo "$RECIPIENT_FILE not found; configure the age public recipient key and keep its private key off this host" >&2
  exit 1
fi

chown root:root "$ENV_FILE"
chmod 0600 "$ENV_FILE"
install -d -m 0755 /usr/local/bin
install -d -m 0755 /etc/systemd/system/para-db-backup.service.d
install -d -m 0755 /var/lib/para-backup
install -m 0755 "$REPO_DIR/scripts/ops/para-backup-offsite.sh" \
  /usr/local/bin/para-backup-offsite.sh

# Copy immediately so the health endpoint only recovers after the remote
# database and media copies have both been verified.
/usr/local/bin/para-backup-offsite.sh

install -m 0644 "$REPO_DIR/scripts/ops/para-db-backup.offsite.conf" \
  /etc/systemd/system/para-db-backup.service.d/offsite.conf
systemctl daemon-reload
systemctl enable --now para-db-backup.timer

echo "off-site backup installed; the next scheduled database backup will upload automatically"

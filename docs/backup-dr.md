# Disaster Recovery & Database Backup Runbook: TestRank V2

**Document Identifier:** TR-OPS-002  
**Classification:** Operational Safety & Disaster Recovery  
**Scope:** PostgreSQL Assessment Database, Schema Migrations, and State Recovery  

---

## 1. Objectives & RPO/RTO Targets

| Metric | Target | Description |
| :--- | :--- | :--- |
| **RPO (Recovery Point Objective)** | $\le 15\text{ minutes}$ | Maximum tolerable data loss window in disastrous failure. |
| **RTO (Recovery Time Objective)** | $\le 30\text{ minutes}$ | Maximum tolerable duration to restore operational state. |
| **Data Integrity Level** | 100% | Zero loss of finalized exam results or submitted candidate answers. |

---

## 2. Automated Backup Strategy

### 2.1 Daily Full Physical/Logical Snapshots
Automated daily dumps using `pg_dump` with custom compression:

```bash
#!/usr/bin/env bash
set -euo pipefail

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="/var/backups/testrank"
mkdir -p "${BACKUP_DIR}"

BACKUP_FILE="${BACKUP_DIR}/testrank_v2_${TIMESTAMP}.dump"

echo "Creating compressed PostgreSQL dump..."
pg_dump -U testrank -d testrank_v2 -F c -b -v -f "${BACKUP_FILE}"

# Encrypt backup archive
gpg --symmetric --batch --yes --passphrase-file /etc/testrank/backup.key "${BACKUP_FILE}"
rm -f "${BACKUP_FILE}"

echo "Backup complete: ${BACKUP_FILE}.gpg"
```

### 2.2 Continuous WAL Archiving (Point-In-Time Recovery)
In PostgreSQL `postgresql.conf`:
```ini
wal_level = replica
archive_mode = on
archive_command = 'test ! -f /mnt/wal_archive/%f && cp %p /mnt/wal_archive/%f'
archive_timeout = 900 # Forces segment rotation every 15 minutes
```

---

## 3. Disaster Recovery Restoration Playbook

### Step 1: Halt Application Traffic
Temporarily redirect ingress traffic to maintenance mode:
```bash
docker compose -f docker-compose.prod.yml stop backend frontend
```

### Step 2: Database Restoration
1. Decrypt target backup:
   ```bash
   gpg --decrypt --batch --passphrase-file /etc/testrank/backup.key \
       /var/backups/testrank/testrank_v2_YYYYMMDD_HHMMSS.dump.gpg > /tmp/restore.dump
   ```
2. Restore schema and data using `pg_restore`:
   ```bash
   pg_restore -U testrank -d testrank_v2 --clean --if-exists -v /tmp/restore.dump
   rm -f /tmp/restore.dump
   ```

### Step 3: Run Database Migrations
Verify database schema is aligned with current application code:
```bash
cd backend
alembic upgrade head
```

### Step 4: Validate Data Consistency
Run verification query:
```sql
SELECT 
    COUNT(*) AS total_attempts,
    COUNT(CASE WHEN status = 'SUBMITTED' THEN 1 END) AS submitted_count,
    (SELECT COUNT(*) FROM results) AS results_count
FROM attempts;
```
Ensure `submitted_count` matches `results_count` (100% submission integrity guarantee).

### Step 5: Resume Application Services
```bash
docker compose -f docker-compose.prod.yml start backend frontend
```

---

## 4. Disaster Drill Verification Cadence
- **Frequency:** Monthly rehearsal on staging environment.
- **Verification Verification:** Restore backup into isolated database, execute `pytest`, and verify all candidate attempts and results are identical.

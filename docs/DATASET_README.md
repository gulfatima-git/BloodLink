# BloodLink dataset

**SYNTHETIC DATA ONLY.** Person names, accounts, phone values, and events are synthetic. Donor points are area-level fixtures. Never use real patient, donor, or hospital records in this demo.

The hospital fixtures use 50 real facility names across 18 Pakistani cities. Facility coordinates, staff accounts, approval states and blood requests are demo data. The fixtures do not represent hospital participation or live blood needs. User names come from the Pakistani Faker locale, donor phone fixtures use a synthetic +92 pattern, and sample notifications are written in English.

## Generate and seed

From a fresh clone, use PowerShell and Node 24:

```powershell
Set-Location C:\Gul\BloodLink\backend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

For an existing checkout, keep your current `.env`. Set `MONGODB_URI` to your Atlas connection string, `DB_NAME=bloodlink_dev`, and `JWT_SECRET` to a separate random secret of at least 32 characters. Keep the URI and JWT secret private. The database user needs write access and permission to create indexes and manage collection validators.

The generated files are included. To regenerate them with Faker seed 42:

```powershell
python -m pip install -r scripts/requirements.txt
python scripts/generate_data.py
```

To populate an empty database or add missing fixture IDs while preserving existing records:

```powershell
npm.cmd run seed
```

To delete the eight dataset collections and repopulate a disposable demo database:

```powershell
npm.cmd run seed:reset -- --confirm
```

Use `node scripts/reset.js --confirm` when you only want to drop those collections. Both reset commands refuse production unless `--force-prod` is also present. Check `DB_NAME` before confirming a reset. Pause demo writes and export any demo state you need to keep.

The seeder prepares the data and hashes new demo passwords individually using `BCRYPT_SALT_ROUNDS`. This may take several minutes with the default cost. It applies all eight collection validators, creates the declared indexes, and then inserts fixtures in dependency order in one transaction. Use Atlas or a local replica set for this workflow. Reset drops and schema setup happen before the insert transaction, so a failed reseed after dropping collections can leave the dataset collections empty. Rerun the guarded seed or use the archive restore if you need the prior state.

## Collection counts

| Collection | Count |
|---|---:|
| `users` | 1051 |
| `donors` | 1000 |
| `hospitals` | 50 |
| `bloodRequests` | 500 |
| `donorResponses` | 1030 |
| `donations` | 250 |
| `notifications` | 102 |
| `auditLogs` | 102 |

| Blood group | Donors | Share |
|---|---:|---:|
| O+ | 315 | 31.50% |
| B+ | 298 | 29.80% |
| A+ | 227 | 22.70% |
| AB+ | 68 | 6.80% |
| O− | 28 | 3.50% |
| B− | 23 | 2.88% |
| A− | 22 | 2.75% |
| AB− | 9 | 1.13% |

The demo has 14 donor cities and at least one open request with a matching lead within 10 km in each. Requests span 15 cities including the deliberate Gwadar no-match case.

The weights are illustrative test data. Shares are rounded independently.

## Demo accounts

**Synthetic application password for every account below:** `BloodLink-Demo-42! (SYNTHETIC ONLY)`

| Scenario | Email | Expected behavior |
|---|---|---|
| Admin | `admin@example.test` | Active administrator |
| Approved hospital | `staff01@example.test` | Active hospital staff with approved workflows |
| Pending hospital | `staff04@example.test` | Can sign in with `approvalStatus: "pending"`. Approval-gated workflows stay locked. |
| Rejected hospital | `staff05@example.test` | Staff account is suspended. Protected workflows are blocked |
| Donor at the 10 km boundary | `donor0001@example.test` | Active donor with consent and availability on |
| Donor without coordinates | `donor0002@example.test` | Active donor whose location sharing is off |

These are application accounts for the synthetic dataset. Atlas database credentials and the JWT signing secret are separate.

## Intentional edge cases

IDs are listed in [fixtures.json](../backend/scripts/data/fixtures.json).

- A donor has no GeoJSON point and has location sharing turned off.
- A donor is 10 km from the boundary request's collection site, within floating-point tolerance.
- A Gwadar request has no donors within 50 km.
- One open request expires 45 seconds after the dataset's `asOf` clock. Use an injected test clock or regenerate with an explicit `--as-of` UTC timestamp for a fresh timeline. Seeding preserves that timeline.
- `duplicateEmailAttempt.json` contains a registration attempt with an existing email and an expected HTTP 409. It is a test input. Neither it nor `fixtures.json` is inserted.
- The regular fixtures also include expired requests, suspended donors, and pending and rejected hospital accounts.

## Backup and recovery demo (SRS §5.1)

Install the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/). Use an Atlas database user with read rights on `bloodlink_dev` and restore rights on the empty demo databases. In the URI below, use the Atlas host list and options from your working connection, leaving out the username, password, and database path. The tools prompt for the password when `--username` is supplied without a password. Run the dump when demo writes are paused.

```powershell
New-Item -ItemType Directory -Force backups | Out-Null
$uri = 'mongodb+srv://<atlas-host>/?authSource=admin'
$dbUser = '<atlas-database-user>'
mongodump --uri=$uri --username=$dbUser --db=bloodlink_dev --archive=./backups/bloodlink-dev.archive.gz --gzip
mongorestore --uri=$uri --username=$dbUser --archive=./backups/bloodlink-dev.archive.gz --gzip --nsInclude='bloodlink_dev.*' --nsFrom='bloodlink_dev.*' --nsTo='bloodlink_restore_demo.*' --stopOnError
```

The archive is the full recovery demonstration. Compare counts in the source and restore databases, then check the restored donor indexes and collection validator with mongosh:

```javascript
const source = db.getSiblingDB("bloodlink_dev");
const restored = db.getSiblingDB("bloodlink_restore_demo");
for (const name of ["users", "donors", "hospitals", "bloodRequests", "donorResponses", "donations", "notifications", "auditLogs"]) {
  printjson({ collection: name, source: source.getCollection(name).countDocuments(), restored: restored.getCollection(name).countDocuments() });
}
printjson(restored.donors.getIndexes());
printjson(restored.getCollectionInfos({ name: "donors" })[0].options);
```

Use a separate destination for a portable, one-collection Extended JSON round trip. JSON carries document data and BSON type representations. Use the binary archive when index and validator metadata must also be restored.

```powershell
mongoexport --uri=$uri --username=$dbUser --db=bloodlink_dev --collection=donors --jsonFormat=canonical --jsonArray --out=./backups/bloodlink-donors.json
mongoimport --uri=$uri --username=$dbUser --db=bloodlink_json_demo --collection=donors --jsonArray --file=./backups/bloodlink-donors.json --stopOnError
```

Keep backup files out of Git because they include account records and password hashes.

Atlas documents optional Free (M0) backups as a paid, limited-rollout preview with daily snapshots, four retained snapshots, and no on-demand snapshots. The demo uses manual archives so it can run without that feature. [Atlas Free Cluster Backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/)

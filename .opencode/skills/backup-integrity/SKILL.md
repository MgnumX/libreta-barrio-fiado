---
name: backup-integrity
description: Verify commercial-system backups before restore or migration. Use when inspecting, validating, importing, exporting, or recovering customer, sales, inventory, payment, or accounting backups.
---

# Backup integrity for commercial systems

Use this workflow before restoring a backup into any system that stores business records. Keep the process usable offline and avoid changing live data during verification.

## 1. Identify the system and backup format

- Locate the export and import code, schema or migrations, storage engine, and existing tests.
- Read the backup without executing embedded content. Treat JSON, CSV, SQL dumps, archives, and filenames as untrusted input.
- Confirm the expected format and version from the application itself. Record whether older formats are supported.
- Identify all stores or tables the restore changes, including settings, payment configuration, inventory, and audit history.

## 2. Validate before any write

- Parse the complete file before opening a write transaction or clearing records.
- Check the root type, required collections, supported schema version, required fields, data types, finite numeric values, and allowed enum values.
- Check primary keys for valid values and duplicates. Check references between records when the schema defines them.
- Check domain invariants only when the application defines them. Examples include nonnegative quantities, valid timestamps, or a documented balance-to-ledger calculation; do not invent accounting rules.
- Bound file size and collection counts when the application already has practical limits. Avoid changing offline operation by adding a network validation dependency.
- Return a useful validation error and leave the live database untouched when any check fails.

## 3. Restore atomically

- Stage or validate all records in memory before writing.
- For IndexedDB, put every affected object store in one `readwrite` transaction. Queue clear and put requests synchronously in that transaction, and report success only from `transaction.oncomplete`.
- For SQLite or another transactional database, use one transaction for all affected tables and commit only after every insert and constraint check succeeds.
- If the target is a file-based store without transactions, write a complete temporary file, flush it where supported, then replace the original with an atomic rename. Keep the prior file until replacement succeeds.
- On request error, quota error, constraint failure, or abort, roll back the whole restore. Do not catch an individual write error and continue.
- Do not clear settings or tables absent from the backup unless the documented restore contract says they are replaced. Make the replacement scope explicit to the user.

## 4. Confirm and protect the operator

- Before replacing live records, show a confirmation that names the affected data and states that current data will be replaced.
- On cancellation, do not read or import the selected file, and reset the file input so the same file can be selected again.
- Keep a verified pre-restore export when the application supports it, but do not require an internet service to restore an offline system.
- Never import into the production database merely to see whether a backup parses. Use a disposable test database or isolated copy for end-to-end restore checks.

## 5. Test failure and success paths

Add tests covering:

1. Invalid JSON and a missing or wrong-shaped required collection.
2. Invalid records, duplicate primary keys, unsupported versions, and malformed settings.
3. A failed write or constraint violation after writes have started; assert that all preexisting records remain unchanged.
4. A valid backup; assert the documented replacement scope, restored record counts, settings, and key values.
5. User cancellation; assert that no database transaction starts.
6. Offline operation; assert that parsing and restoration do not require remote services.

Prefer a real database transaction in integration tests. If a test double is used, make it model rollback explicitly and label what it does not cover. A validation-only test does not prove transaction rollback.

## 6. Report the result

Report the format/version checked, records and stores checked, tests run, and whether the live database was changed. Distinguish validation from a completed restore. If some invariant cannot be verified, state exactly which one and preserve the original data.
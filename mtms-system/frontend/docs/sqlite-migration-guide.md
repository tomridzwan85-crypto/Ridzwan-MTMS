# Panduan Migrasi JSON (`mtms_db_v1`) ke SQLite3

1. Log masuk sebagai **Admin** dan buka **Tetapan Sistem → Sandaran, Data Demo & Integriti**.
2. Klik **Eksport Sandaran (JSON)** untuk memuat turun fail `MTMS_Backup_*.json`.
3. Jalankan skrip pengimport Python:
   ```python
   from pathlib import Path
   from backend.app.database.json_importer import import_mtms_json_to_sqlite
   import_mtms_json_to_sqlite(Path("MTMS_Backup.json"))
   ```
4. Sahkan skema menggunakan `python3 frontend/scripts/verify-schema.py`.

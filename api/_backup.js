const crypto = require("crypto");
const { readDatabase, writeDatabase, uploadDocument, downloadFile } = require("./_lib");

async function createBackup() {
  const database = await readDatabase();
  const snapshot = { ...database, backups: [] };
  const message = await uploadDocument(snapshot, "imtihonpro:daily-backup");
  database.backups = Array.isArray(database.backups) ? database.backups : [];
  database.backups.unshift({
    id: crypto.randomUUID(),
    fileId: message.document.file_id,
    createdAt: new Date().toISOString()
  });
  database.backups = database.backups.slice(0, 60);
  await writeDatabase(database);
  return database.backups[0];
}

async function restoreBackup(backupId) {
  const current = await readDatabase();
  const backup = (current.backups || []).find((item) => item.id === backupId);
  if (!backup) throw new Error("Backup not found");
  const snapshot = await downloadFile(backup.fileId);
  if (!snapshot || typeof snapshot.users !== "object") throw new Error("Backup contents are invalid");
  snapshot.backups = current.backups || [];
  await writeDatabase(snapshot);
  return backup;
}

module.exports = { createBackup, restoreBackup };

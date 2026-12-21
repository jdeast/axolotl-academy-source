import { useRef, useState } from 'react';
import { BackupError, backupFileName, parseBackup, serializeBackup, type BackupSummary } from '../backup';
import { appBackend, type StoredRecord } from '../storage';

// Export and import of everything on this device. Lives inside the grown-up area, so it is already gated.
// The import part is also offered on the first-run PIN screen (a new install, nothing to protect yet).

type Pending = { entries: [string, StoredRecord][]; summary: BackupSummary };

export function BackupCard() {
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  const exportAll = async () => {
    setBusy(true);
    try {
      const now = new Date();
      const file = serializeBackup(await (await appBackend()).entries(), now);
      const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFileName(now);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage(`Saved ${a.download} (${file.entries.length} items). Keep it somewhere safe, off this tablet.`);
    } catch {
      setMessage('Export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="parent-card">
      <h2>Backup</h2>
      <p className="parent-help">
        One file with every kid, setting, pearl, and drawing on this device. Nothing is uploaded anywhere.
        The online helper’s key is left out, so type it in again after a restore.
      </p>
      <div className="parent-row">
        <button type="button" className="pill dark" disabled={busy} onClick={exportAll}>
          Export backup
        </button>
        <ImportBackup />
      </div>
      {message && <p className="parent-note-dark">{message}</p>}
    </section>
  );
}

/**
 * "Import backup…": pick a file, see what is in it, confirm, then everything on the device is replaced and the app
 * reloads. `firstRun` words it for a new install (nothing here yet) and styles it for the dark PIN screen.
 */
export function ImportBackup({ firstRun = false }: { firstRun?: boolean }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  const choose = async (f: File | undefined) => {
    if (!f) return;
    setMessage(undefined);
    try {
      setPending(parseBackup(await f.text()));
    } catch (e) {
      setMessage(e instanceof BackupError ? e.message : 'Could not read that file.');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const backend = await appBackend();
      await backend.clear();
      await backend.setMany(pending.entries);
      // Reload so every part of the app starts from the restored data.
      location.reload();
    } catch {
      setBusy(false);
      setMessage('Restore stopped partway. Import the same file again to finish.');
    }
  };

  const when = pending?.summary.createdAt ? new Date(pending.summary.createdAt).toLocaleString() : 'an unknown date';
  const what = pending
    ? `${pending.summary.profiles.length ? pending.summary.profiles.join(', ') : 'no kids'}, ${pending.summary.entries} items, ${pending.summary.blobs} pictures`
    : '';
  const button = firstRun ? 'pill' : 'pill dark';

  return (
    <>
      {pending ? (
        <div className={firstRun ? 'first-run-import' : 'parent-confirm'}>
          <p>
            {firstRun ? (
              <>Set this device up from the backup made {when}? It has {what}. The backup's grown-up PIN comes with it.</>
            ) : (
              <>
                Replace <strong>everything on this device</strong> with the backup from {when}?
                <br />
                It has {what}.
              </>
            )}
          </p>
          <div className="parent-row">
            <button type="button" className={firstRun ? 'pill big' : 'pill danger'} disabled={busy} onClick={restore}>
              {firstRun ? 'Restore' : 'Replace everything'}
            </button>
            <button type="button" className={button} disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={button} disabled={busy} onClick={() => fileInput.current?.click()}>
          {firstRun ? '📂 Restore from a backup…' : 'Import backup…'}
        </button>
      )}
      <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void choose(e.target.files?.[0])} />
      {message && <p className={firstRun ? 'pin-lead' : 'parent-note-dark'}>{message}</p>}
    </>
  );
}

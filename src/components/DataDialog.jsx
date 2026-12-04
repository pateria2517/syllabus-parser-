import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';

export default function DataDialog({
  open,
  onClose,
  themePref,
  onChangeThemePref,
  state,
  onImportBackup,
  onClearAllData
}) {
  const dialogRef = useRef(null);
  const fileRef = useRef(null);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setImportError('');
      setImportSuccess('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-syllabus-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportSuccess('Exported study ledger & exams backup JSON.');
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.topics) || !Array.isArray(parsed.exams)) {
        setImportError('Invalid backup file: expected JSON with "topics" and "exams" arrays.');
        return;
      }
      onImportBackup(parsed);
      setImportError('');
      setImportSuccess(
        `Restored ${parsed.topics.length} topics and ${parsed.exams.length} exams.`
      );
    } catch {
      setImportError('Could not parse JSON backup file.');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="notion-dialog"
      closedby="any"
      onClose={onClose}
      aria-labelledby="edition-prefs-title"
    >
      <div className="dialog-header">
        <h2 id="edition-prefs-title" className="dialog-title">
          Appearance &amp; Backup
        </h2>
        <form method="dialog">
          <button
            type="submit"
            className="btn btn--sm btn--ghost btn--icon"
            aria-label="Close preferences dialog"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </form>
      </div>

      <fieldset className="dialog-section">
        <legend style={{ fontWeight: 600, fontSize: '0.875rem', paddingInline: '0.35rem' }}>
          Appearance
        </legend>
        <div className="segmented-group" role="radiogroup" aria-label="Color scheme preference">
          {[
            { id: 'system', label: 'System Default' },
            { id: 'light', label: 'Light' },
            { id: 'dark', label: 'Dark' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={themePref === opt.id}
              aria-pressed={themePref === opt.id}
              className="segmented-btn"
              onClick={() => onChangeThemePref(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="dialog-section">
        <p style={{ margin: '0 0 0.65rem', fontWeight: 600, fontSize: '0.875rem' }}>
          Backup &amp; Restore Data
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button type="button" className="btn btn--primary" onClick={handleExportJson}>
            <Download size={14} aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="btn"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={14} aria-hidden="true" />
            <span>Restore JSON</span>
          </button>

          <button
            type="button"
            className="btn"
            onClick={() => {
              onClearAllData();
              setImportError('');
              setImportSuccess('Cleared all topics and examinations.');
            }}
          >
            Clear All Data
          </button>
        </div>

        {importError && (
          <p className="field-error" role="alert" style={{ marginTop: '0.65rem' }}>
            {importError}
          </p>
        )}
        {importSuccess && (
          <p className="field-hint" role="status" style={{ marginTop: '0.65rem', fontWeight: 700 }}>
            {importSuccess}
          </p>
        )}
      </div>

      <form method="dialog" style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn--primary">
          Done
        </button>
      </form>
    </dialog>
  );
}

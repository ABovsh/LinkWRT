// Themes from a file, or pasted: someone's theme, or your own from another router.
import { type ReactElement, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { errorMessage } from '@/lib/utils';
import type { CustomTheme } from '@/theme/custom-runtime';
import { type Imported, parseImport } from './transfer';

/** 24 themes with every colour are about 60 kB. */
const MAX_BYTES = 512 * 1024;

export function ImportDialog({
  open,
  onClose,
  taken,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  taken: readonly CustomTheme[];
  onImport: (found: Imported) => void;
}): ReactElement {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const close = (): void => {
    setText('');
    setError(undefined);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import themes</DialogTitle>
          <DialogDescription>
            Choose a file, or paste its text. The themes are added to yours, and the one in use stays.
          </DialogDescription>
        </DialogHeader>
        <input
          type="file"
          accept=".json,application/json"
          aria-label="Theme file"
          className="text-sm"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file === undefined) return;
            setError(undefined);
            if (file.size > MAX_BYTES) {
              setError('That file is too large for themes.');
              return;
            }
            file.text().then(setText, (err: unknown) => {
              setError(errorMessage(err));
            });
          }}
        />
        <textarea
          aria-label="Theme text"
          rows={8}
          spellCheck={false}
          className="w-full rounded-lg border border-input bg-card p-3 font-mono text-xs"
          placeholder='{ "name": "…", "base": "…", "colors": { … } }'
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(undefined);
          }}
        />
        {error !== undefined && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={text.trim() === ''}
            onClick={() => {
              try {
                const found = parseImport(text, taken);
                close();
                onImport(found);
              } catch (err) {
                setError(errorMessage(err));
              }
            }}
          >
            Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from 'react';
import { Upload } from '@/components/icons';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Zona para soltar un archivo o hacer clic y elegirlo. */
export function FileDrop({
  id,
  label,
  hint,
  accept,
  file,
  onFile,
}: {
  id: string;
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const dropped = e.dataTransfer.files[0];
          if (dropped) onFile(dropped);
        }}
        className={cn(
          'grid min-h-36 cursor-pointer place-items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors hover:bg-muted/40',
          over && 'border-primary bg-primary/5',
          file && 'border-solid',
        )}
      >
        <span className="mx-auto grid size-10 place-items-center rounded-lg border bg-background">
          <Upload className="size-5 text-muted-foreground" />
        </span>
        {file ? (
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate text-sm font-medium">{file.name}</span>
            <span className="text-xs text-muted-foreground">Hacé clic para cambiarlo</span>
          </span>
        ) : (
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">Arrastrá el archivo acá</span>
            <span className="text-xs text-muted-foreground">o hacé clic · {hint}</span>
          </span>
        )}
        <input
          id={id}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  );
}

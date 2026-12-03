import type { ReactNode } from 'react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PendingLabel } from '@/components/pending-label';
import { Button } from '@/components/ui/button';

export function FormDialog({
  title,
  description,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-x-hidden overflow-y-auto sm:max-w-lg [&>*]:min-w-0 [&>form]:grid-cols-1">
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Pie común de los formularios: acción secundaria a la izquierda, Cancelar y Guardar a la derecha. */
export function FormActions({
  pending,
  submitLabel = 'Guardar',
  extra,
}: {
  pending: boolean;
  submitLabel?: string;
  extra?: ReactNode;
}) {
  return (
    <DialogFooter className="mt-2 items-center sm:justify-between">
      <div>{extra}</div>
      <div className="flex gap-2">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          <PendingLabel pending={pending} idle={submitLabel} busy="Guardando…" />
        </Button>
      </div>
    </DialogFooter>
  );
}

import { memo, useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// Lista curada para finanzas personales. Sin descargas externas: cada instalación funciona offline.
// prettier-ignore
const EMOJIS = [
  '🏦', '💳', '💵', '💶', '💰', '🪙', '👛', '💼', '📈', '📉', '🧾', '🏧',
  '🛒', '🍽️', '☕', '🍔', '🍕', '🥩', '🍷', '🍺', '🚌', '🚗', '⛽', '🚕',
  '✈️', '🏨', '🏠', '💡', '💧', '🔥', '📱', '🌐', '📺', '🎮', '🍿', '🎬',
  '🎵', '📚', '🎓', '✏️', '🩺', '💊', '🦷', '🏋️', '👕', '👟', '💄', '💇',
  '🐕', '🐈', '👶', '🧸', '🎁', '🎉', '💍', '❤️', '🛠️', '🧹', '🪴', '🚿',
  '🏥', '🛡️', '📦', '🧳', '⚽', '🎨', '💻', '🖨️', '📷', '🔧', '🏷️', '⭐',
];

export function EmojiPicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (emoji: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  // Estable: la grilla memoizada no se vuelve a renderizar al escribir en el formulario.
  const pick = useCallback(
    (emoji: string) => {
      onChange(emoji);
      setOpen(false);
    },
    [onChange],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="size-14 shrink-0 rounded-xl text-3xl"
          aria-label={`${label}: ${value}. Cambiar emoji`}
        >
          {value}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <EmojiGrid value={value} onPick={pick} />
        <Input
          className="mt-3"
          placeholder="O pegá cualquier emoji"
          maxLength={16}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.currentTarget.value.trim()) {
              e.preventDefault();
              pick(e.currentTarget.value.trim());
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

const EmojiGrid = memo(function EmojiGrid({
  value,
  onPick,
}: {
  value: string;
  onPick: (emoji: string) => void;
}) {
  return (
    <div className="grid grid-cols-8 gap-1">
      {EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onPick(emoji)}
          className={cn(
            'grid size-8 place-items-center rounded-md text-xl hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            emoji === value && 'bg-primary/15',
          )}
          aria-label={emoji}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
});

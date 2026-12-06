import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { banksQuery } from '@/lib/queries';
import { BANK_LOGOS } from './bank-logo';

/**
 * Ícono de una cuenta: si es de un banco con logo en `public/logos`, muestra ese logo; si no, el emoji.
 * La cuenta solo trae `bankId`, así que el slug sale del catálogo de bancos (ya en caché).
 */
export function AccountAvatar({
  account,
  className,
  logoClassName,
}: {
  account: { emoji: string; bankId: string | null };
  /** Tamaño y forma de la baldosa (por ejemplo `size-11 rounded-xl text-2xl`). */
  className?: string;
  /** Tamaño extra del logo dentro de la baldosa. */
  logoClassName?: string;
}) {
  const { data: banks = [] } = useQuery(banksQuery);
  const [failed, setFailed] = useState(false);
  const slug = account.bankId ? banks.find((b) => b.id === account.bankId)?.slug : null;
  const src = slug ? BANK_LOGOS[slug]?.src : undefined;

  return (
    <span
      aria-hidden
      className={cn('grid shrink-0 place-items-center rounded-xl bg-muted', className)}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          className={cn('size-[60%] object-contain', logoClassName)}
          onError={() => setFailed(true)}
        />
      ) : (
        account.emoji
      )}
    </span>
  );
}

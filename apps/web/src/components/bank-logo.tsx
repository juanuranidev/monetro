import { useState } from 'react';
import { cn } from 'cn';

/**
 * Logos en `public/logos`: el isotipo de Santander (JPG, fondo blanco) y el logo de Galicia de su
 * sitio oficial (PNG con transparencia). Se muestran sobre un chip blanco. `color` es el color del
 * banco, que se usa para la inicial cuando no hay logo.
 */
const BANK_LOGOS: Record<string, { src: string; color: string }> = {
  santander: { src: '/logos/santander.jpg', color: '#EC0000' },
  galicia: { src: '/logos/galicia.png', color: '#FF7A00' },
};

/**
 * Logo del banco. Si no hay logo o no carga, muestra la inicial en un cuadrado con el color del banco
 * (o gris, para bancos propios).
 */
export function BankLogo({
  slug,
  name,
  className,
}: {
  slug: string | null;
  name: string;
  className?: string;
}) {
  const logo = slug ? BANK_LOGOS[slug] : undefined;
  const [failed, setFailed] = useState(false);

  if (logo && !failed) {
    return (
      <span
        aria-hidden
        className={cn(
          'flex h-5 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[5px] bg-white px-1.5',
          className,
        )}
      >
        <img
          src={logo.src}
          alt=""
          className="max-h-full max-w-full object-contain"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  const initial = name.replace(/^Banco\s+/i, '').trim().charAt(0).toUpperCase() || '?';
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-[5px] text-[11px] leading-none font-semibold text-white',
        className,
      )}
      style={{ backgroundColor: logo?.color ?? 'var(--muted-foreground)' }}
    >
      {initial}
    </span>
  );
}

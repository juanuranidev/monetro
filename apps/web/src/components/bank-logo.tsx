import { useState } from 'react';
import { cn } from 'cn';

/**
 * Isotipos en `public/logos`: el de Santander (WebP), el de Galicia (PNG) y el de Mercado Pago (SVG, solo
 * el ícono). Ocupan el mismo cuadrado
 * de 20 px que la inicial, sin chip extra. `color` es el color del banco, que se usa para la inicial
 * cuando no hay logo.
 */
export const BANK_LOGOS: Record<string, { src?: string; color: string }> = {
  santander: { src: '/logos/santander.webp', color: '#EC0000' },
  galicia: { src: '/logos/galicia.png', color: '#FF7A00' },
  mercadopago: { src: '/logos/mercado-pago.svg', color: '#009EE3' },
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

  if (logo?.src && !failed) {
    return (
      <span
        aria-hidden
        className={cn(
          'grid size-5 shrink-0 place-items-center overflow-hidden rounded-[5px]',
          className,
        )}
      >
        <img
          src={logo.src}
          alt=""
          className="size-full object-contain"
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
        'grid size-5 shrink-0 place-items-center rounded-[5px] text-xs leading-none font-semibold text-white',
        className,
      )}
      style={{ backgroundColor: logo?.color ?? 'var(--muted-foreground)' }}
    >
      {initial}
    </span>
  );
}

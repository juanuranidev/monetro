/**
 * Dónde sacar cada archivo de cada banco, con su captura. Es el único lugar donde se cambian las
 * imágenes: por banco (la clave es el slug del catálogo) y por dato.
 *
 * `image` es la ruta dentro de `public/` (por ejemplo `/import-guides/santander-resumen.png`). Mientras
 * sea null se muestra un espacio reservado con el mismo tamaño.
 */
export interface ImportGuideStep {
  /** Qué archivo se pide: `statement` (resumen PDF) o `movements` (movimientos Excel). */
  key: 'statement' | 'movements';
  /** Nombre corto del dato, por ejemplo «Resumen de cuenta». */
  label: string;
  /** Explicación de dónde está en el sitio o la app del banco. */
  caption: string;
  /** Ruta de la captura en public/, o null para el espacio reservado. */
  image: string | null;
  /** Texto alternativo de la captura. */
  alt: string;
}

export const IMPORT_GUIDES: Record<string, ImportGuideStep[]> = {
  santander: [
    {
      key: 'statement',
      label: 'Resumen de cuenta',
      caption: 'Descargalo en PDF desde el resumen de la cuenta, en el período que quieras importar.',
      image: '/import-guides/santander-resumen.png',
      alt: 'Dónde descargar el resumen de cuenta en PDF',
    },
    {
      key: 'movements',
      label: 'Movimientos',
      caption: 'Exportá los movimientos a Excel (.xlsx) desde el listado de movimientos. Es opcional.',
      image: '/import-guides/santander-movimientos.png',
      alt: 'Dónde exportar los movimientos a Excel',
    },
  ],
};

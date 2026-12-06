import { z } from 'zod';
import { emojiSchema } from './catalogs.js';

/**
 * Íconos de categoría. La base guarda la clave; el dibujo (Tabler) lo resuelve la web. Las claves son
 * estables: no se renombran, porque están guardadas en las categorías.
 */
export const CATEGORY_ICONS = [
  { key: 'tag', label: 'Etiqueta' },
  { key: 'cart', label: 'Compras' },
  { key: 'bag', label: 'Bolsa' },
  { key: 'food', label: 'Comida' },
  { key: 'coffee', label: 'Café' },
  { key: 'pizza', label: 'Pizza' },
  { key: 'beer', label: 'Bebidas' },
  { key: 'bus', label: 'Colectivo' },
  { key: 'car', label: 'Auto' },
  { key: 'gas-pump', label: 'Combustible' },
  { key: 'bike', label: 'Bici' },
  { key: 'plane', label: 'Viaje' },
  { key: 'home', label: 'Casa' },
  { key: 'sofa', label: 'Muebles' },
  { key: 'bulb', label: 'Luz' },
  { key: 'droplet', label: 'Agua' },
  { key: 'flame', label: 'Gas' },
  { key: 'wifi', label: 'Internet' },
  { key: 'world', label: 'Web' },
  { key: 'phone', label: 'Teléfono' },
  { key: 'laptop', label: 'Tecnología' },
  { key: 'stethoscope', label: 'Salud' },
  { key: 'pill', label: 'Farmacia' },
  { key: 'heart', label: 'Bienestar' },
  { key: 'barbell', label: 'Gimnasio' },
  { key: 'movie', label: 'Entretenimiento' },
  { key: 'ticket', label: 'Espectáculos' },
  { key: 'music', label: 'Música' },
  { key: 'book', label: 'Libros' },
  { key: 'school', label: 'Educación' },
  { key: 'shirt', label: 'Ropa' },
  { key: 'paw', label: 'Mascotas' },
  { key: 'baby', label: 'Hijos' },
  { key: 'gift', label: 'Regalos' },
  { key: 'briefcase', label: 'Trabajo' },
  { key: 'coins', label: 'Ingresos' },
  { key: 'cash', label: 'Efectivo' },
  { key: 'wallet', label: 'Billetera' },
  { key: 'credit-card', label: 'Tarjeta' },
  { key: 'bank', label: 'Banco' },
  { key: 'receipt', label: 'Impuestos' },
  { key: 'store', label: 'Negocio' },
  { key: 'tool', label: 'Reparaciones' },
  { key: 'key', label: 'Alquiler' },
  { key: 'truck', label: 'Envíos' },
] as const;
export type CategoryIconKey = (typeof CATEGORY_ICONS)[number]['key'];
const CATEGORY_ICON_KEYS = CATEGORY_ICONS.map((i) => i.key) as [
  CategoryIconKey,
  ...CategoryIconKey[],
];
export const categoryIconSchema = z.enum(CATEGORY_ICON_KEYS);

/**
 * Compatibilidad: las categorías creadas con emoji (antes de los íconos) se muestran con el ícono
 * equivalente. Los emojis que no están acá siguen mostrándose como emoji, hasta que se elija un ícono.
 */
export const LEGACY_EMOJI_ICON: Record<string, CategoryIconKey> = {
  '🛒': 'cart',
  '🍽️': 'food',
  '🚌': 'bus',
  '💡': 'bulb',
  '🩺': 'stethoscope',
  '🍿': 'movie',
  '📚': 'book',
  '👕': 'shirt',
  '✈️': 'plane',
  '💻': 'laptop',
  '🐕': 'paw',
  '🎁': 'gift',
  '💼': 'briefcase',
  '💰': 'coins',
  '💳': 'credit-card',
  '🏠': 'home',
  '🚰': 'droplet',
  '🔥': 'flame',
  '🌐': 'world',
  '🏷️': 'tag',
};

/** Ícono que se muestra para una categoría: el elegido, o el equivalente de su emoji. Null si no hay. */
export function categoryIconKey(category: {
  icon?: string | null;
  emoji?: string | null;
}): CategoryIconKey | null {
  const chosen = CATEGORY_ICON_KEYS.find((k) => k === category.icon);
  if (chosen) return chosen;
  return category.emoji ? (LEGACY_EMOJI_ICON[category.emoji] ?? null) : null;
}

const categoryFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Ingresá un nombre')
    .max(60, 'El nombre puede tener hasta 60 caracteres'),
  icon: categoryIconSchema.nullish(),
  emoji: emojiSchema,
};

export const categoryInputSchema = z.object({
  ...categoryFields,
  emoji: emojiSchema.default('🏷️'),
});
export type CategoryInput = z.input<typeof categoryInputSchema>;

export const updateCategorySchema = z.object(categoryFields).partial();
export type UpdateCategoryInput = z.input<typeof updateCategorySchema>;

export interface Category {
  id: string;
  name: string;
  /** Clave del ícono elegido; null en categorías anteriores (se usa `categoryIconKey`). */
  icon: CategoryIconKey | null;
  emoji: string;
  /** ISO. */
  createdAt: string;
}

/** Uso de una categoría: cantidad de movimientos, último uso y reglas que la asignan. */
export interface CategoryUsage {
  categoryId: string;
  movements: number;
  /** ISO del último movimiento, o null si no tiene. */
  lastUsedAt: string | null;
  rules: { id: string; name: string }[];
}

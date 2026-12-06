import { type CategoryIconKey, categoryIconKey } from '@monetro/shared';
import type { ComponentType } from 'react';
import {
  CatBabyCarriage,
  CatBook,
  CatBuildingBank,
  CatBuildingStore,
  CatBulb,
  CatBus,
  CatBike,
  CatBarbell,
  CatBeer,
  CatBriefcase,
  CatCar,
  CatCash,
  CatCoffee,
  CatCoin,
  CatCreditCard,
  CatDeviceLaptop,
  CatDeviceMobile,
  CatDroplet,
  CatFlame,
  CatGasStation,
  CatGift,
  CatHeart,
  CatHome,
  CatKey,
  CatMovie,
  CatMusic,
  CatPaw,
  CatPill,
  CatPizza,
  CatReceipt,
  CatSchool,
  CatShirt,
  CatShoppingBag,
  CatShoppingCart,
  CatSofa,
  CatStethoscope,
  CatTag,
  CatTicket,
  CatToolsKitchen2,
  CatTool,
  CatTruck,
  CatWallet,
  CatWifi,
  CatWorld,
  CatPlane,
} from '@/components/icons';
import { cn } from '@/lib/utils';

type Icon = ComponentType<{ size?: number | string; stroke?: number; className?: string }>;

/** Dibujo de cada clave de ícono de categoría. Las claves están en CATEGORY_ICONS (shared). */
const DRAWINGS: Record<CategoryIconKey, Icon> = {
  tag: CatTag,
  cart: CatShoppingCart,
  bag: CatShoppingBag,
  food: CatToolsKitchen2,
  coffee: CatCoffee,
  pizza: CatPizza,
  beer: CatBeer,
  bus: CatBus,
  car: CatCar,
  'gas-pump': CatGasStation,
  bike: CatBike,
  plane: CatPlane,
  home: CatHome,
  sofa: CatSofa,
  bulb: CatBulb,
  droplet: CatDroplet,
  flame: CatFlame,
  wifi: CatWifi,
  world: CatWorld,
  phone: CatDeviceMobile,
  laptop: CatDeviceLaptop,
  stethoscope: CatStethoscope,
  pill: CatPill,
  heart: CatHeart,
  barbell: CatBarbell,
  movie: CatMovie,
  ticket: CatTicket,
  music: CatMusic,
  book: CatBook,
  school: CatSchool,
  shirt: CatShirt,
  paw: CatPaw,
  baby: CatBabyCarriage,
  gift: CatGift,
  briefcase: CatBriefcase,
  coins: CatCoin,
  cash: CatCash,
  wallet: CatWallet,
  'credit-card': CatCreditCard,
  bank: CatBuildingBank,
  receipt: CatReceipt,
  store: CatBuildingStore,
  tool: CatTool,
  key: CatKey,
  truck: CatTruck,
};

/**
 * Ícono de una categoría, con la misma línea que el resto de la app. Si la categoría no tiene ícono ni
 * emoji conocido, muestra su emoji tal cual.
 */
export function CategoryIcon({
  category,
  className,
}: {
  category: { icon?: string | null; emoji?: string | null };
  className?: string;
}) {
  const key = categoryIconKey(category);
  if (!key) return <span aria-hidden>{category.emoji ?? '🏷️'}</span>;
  const Drawing = DRAWINGS[key];
  return <Drawing aria-hidden size={16} stroke={1.75} className={cn('shrink-0', className)} />;
}

import {
  Coffee,
  Droplets,
  Flame,
  Footprints,
  HeartPulse,
  PawPrint,
  Scissors,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Utensils,
  Wrench,
} from 'lucide-react';
import type { SegmentDefinition } from '@/src/types/domain';

const ICON_MAP = {
  scissors: Scissors,
  sparkles: Sparkles,
  'heart-pulse': HeartPulse,
  paw: PawPrint,
  droplets: Droplets,
  wrench: Wrench,
  shirt: Shirt,
  footprints: Footprints,
  'shopping-basket': ShoppingBasket,
  utensils: Utensils,
  flame: Flame,
  coffee: Coffee,
} as const;

export function SegmentIcon({
  iconKey,
  className = 'h-5 w-5',
}: {
  iconKey: SegmentDefinition['iconKey'];
  className?: string;
}) {
  const Icon = ICON_MAP[iconKey];
  return <Icon className={className} aria-hidden="true" />;
}

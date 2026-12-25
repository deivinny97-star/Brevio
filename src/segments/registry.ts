import type { SegmentDefinition, SegmentSlug } from '@/src/types/domain';
import { BARBERSHOP_MANIFEST } from './barbershop/manifest';
import { AESTHETICS_CLINIC_MANIFEST, BEAUTY_SALON_MANIFEST } from './beauty-salon/manifest';
import { CAR_WASH_MANIFEST } from './car-wash/manifest';
import { PIZZERIA_MANIFEST, RESTAURANT_MANIFEST, SNACK_BAR_MANIFEST } from './food/manifest';
import { PET_SHOP_MANIFEST } from './pet-shop/manifest';
import { CLOTHING_STORE_MANIFEST, MINI_MARKET_MANIFEST, SHOE_STORE_MANIFEST } from './retail/manifest';
import { WORKSHOP_MANIFEST } from './workshop/manifest';

export const SEGMENT_REGISTRY: readonly SegmentDefinition[] = [
  BARBERSHOP_MANIFEST,
  BEAUTY_SALON_MANIFEST,
  AESTHETICS_CLINIC_MANIFEST,
  PET_SHOP_MANIFEST,
  CAR_WASH_MANIFEST,
  WORKSHOP_MANIFEST,
  CLOTHING_STORE_MANIFEST,
  SHOE_STORE_MANIFEST,
  MINI_MARKET_MANIFEST,
  RESTAURANT_MANIFEST,
  PIZZERIA_MANIFEST,
  SNACK_BAR_MANIFEST,
];

export function getSegmentBySlug(slug: string | null | undefined): SegmentDefinition | undefined {
  if (!slug) return undefined;
  return SEGMENT_REGISTRY.find((segment) => segment.slug === slug);
}

export function isValidSegmentSlug(slug: string): slug is SegmentSlug {
  return SEGMENT_REGISTRY.some((segment) => segment.slug === slug);
}

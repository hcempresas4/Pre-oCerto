import React from 'react';
import {
  Baby,
  Bike,
  BookOpen,
  BrickWall,
  Car,
  CupSoda,
  Dumbbell,
  Footprints,
  Gem,
  HeartPulse,
  Laptop,
  Luggage,
  Music,
  PawPrint,
  Refrigerator,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sparkles,
  SprayCan,
  Sprout,
  Tag,
  Wrench,
  Zap,
} from 'lucide-react';

export const CATEGORY_ICON_KEYS = [
  'ShoppingBasket',
  'CupSoda',
  'Sparkles',
  'SprayCan',
  'Refrigerator',
  'Smartphone',
  'Laptop',
  'Shirt',
  'Footprints',
  'BrickWall',
  'Wrench',
  'Car',
  'Bike',
  'Sofa',
  'Baby',
  'Dumbbell',
  'HeartPulse',
  'BookOpen',
  'Sprout',
  'PawPrint',
  'Gem',
  'Zap',
  'Music',
  'Luggage',
  'Tag',
] as const;

interface CategoryIconProps {
  iconKey?: string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ iconKey, className = 'h-5 w-5' }) => {
  switch (iconKey) {
    case 'ShoppingBasket':
      return <ShoppingBasket className={className} aria-hidden="true" />;
    case 'CupSoda':
      return <CupSoda className={className} aria-hidden="true" />;
    case 'Sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'SprayCan':
      return <SprayCan className={className} aria-hidden="true" />;
    case 'Refrigerator':
      return <Refrigerator className={className} aria-hidden="true" />;
    case 'Smartphone':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'Laptop':
      return <Laptop className={className} aria-hidden="true" />;
    case 'Shirt':
      return <Shirt className={className} aria-hidden="true" />;
    case 'Footprints':
      return <Footprints className={className} aria-hidden="true" />;
    case 'BrickWall':
      return <BrickWall className={className} aria-hidden="true" />;
    case 'Wrench':
      return <Wrench className={className} aria-hidden="true" />;
    case 'Car':
      return <Car className={className} aria-hidden="true" />;
    case 'Bike':
      return <Bike className={className} aria-hidden="true" />;
    case 'Sofa':
      return <Sofa className={className} aria-hidden="true" />;
    case 'Baby':
      return <Baby className={className} aria-hidden="true" />;
    case 'Dumbbell':
      return <Dumbbell className={className} aria-hidden="true" />;
    case 'HeartPulse':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'BookOpen':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'Sprout':
      return <Sprout className={className} aria-hidden="true" />;
    case 'PawPrint':
      return <PawPrint className={className} aria-hidden="true" />;
    case 'Gem':
      return <Gem className={className} aria-hidden="true" />;
    case 'Zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'Music':
      return <Music className={className} aria-hidden="true" />;
    case 'Luggage':
      return <Luggage className={className} aria-hidden="true" />;
    default:
      return <Tag className={className} aria-hidden="true" />;
  }
};

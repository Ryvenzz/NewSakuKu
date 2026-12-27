import {
  HeartHandshake,
  Sparkles,
  Bot,
  Cpu,
  Utensils,
  Coffee,
  Car,
  Plane,
  Zap,
  Wifi,
  Home,
  ShoppingBag,
  Shirt,
  Tv,
  Gamepad2,
  Music,
  Heart,
  Dumbbell,
  GraduationCap,
  BookOpen,
  Users,
  Gift,
  PawPrint,
  Shield,
  TrendingUp,
  PiggyBank,
  Smartphone,
  Tag,
} from 'lucide-react';

const ICON_MAP = {
  'heart-handshake': HeartHandshake,
  sparkles: Sparkles,
  bot: Bot,
  cpu: Cpu,
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  plane: Plane,
  zap: Zap,
  wifi: Wifi,
  home: Home,
  'shopping-bag': ShoppingBag,
  shirt: Shirt,
  tv: Tv,
  'gamepad-2': Gamepad2,
  music: Music,
  heart: Heart,
  dumbbell: Dumbbell,
  'graduation-cap': GraduationCap,
  'book-open': BookOpen,
  users: Users,
  gift: Gift,
  'paw-print': PawPrint,
  shield: Shield,
  'trending-up': TrendingUp,
  'piggy-bank': PiggyBank,
  smartphone: Smartphone,
  tag: Tag,
} as const;

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name: string;
  className?: string;
}) {
  const Comp = ICON_MAP[name as keyof typeof ICON_MAP] ?? Tag;
  return <Comp className={className} strokeWidth={1.8} />;
}

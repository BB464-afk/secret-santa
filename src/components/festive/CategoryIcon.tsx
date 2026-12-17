import {
  BookOpen,
  Coffee,
  Cookie,
  Cpu,
  Dumbbell,
  Gamepad2,
  Gift,
  Heart,
  Home,
  LampDesk,
  Leaf,
  Luggage,
  Music,
  Palette,
  Puzzle,
  Sparkles,
  Sprout,
  Star,
  Trophy,
  Watch,
} from "lucide-react";

const ICON_MAP = {
  sparkles: Sparkles,
  music: Music,
  cpu: Cpu,
  "lamp-desk": LampDesk,
  coffee: Coffee,
  "book-open": BookOpen,
  cookie: Cookie,
  "gamepad-2": Gamepad2,
  puzzle: Puzzle,
  palette: Palette,
  heart: Heart,
  watch: Watch,
  dumbbell: Dumbbell,
  trophy: Trophy,
  sprout: Sprout,
  home: Home,
  luggage: Luggage,
  leaf: Leaf,
  gift: Gift,
  star: Star,
} as const;

export function CategoryIcon({
  iconKey,
  className = "h-5 w-5",
}: {
  iconKey: string;
  className?: string;
}) {
  const Icon =
    ICON_MAP[iconKey as keyof typeof ICON_MAP] || Gift;
  return <Icon className={className} aria-hidden="true" />;
}

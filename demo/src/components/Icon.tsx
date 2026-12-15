import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  CircleAlert,
  Command,
  CornerDownLeft,
  Database,
  Info,
  MessagesSquare,
  Moon,
  Plug,
  RefreshCw,
  Rows2,
  Rows3,
  Search,
  Sun,
  Trash2,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

const IKON = {
  konsol: MessagesSquare,
  tool: Wrench,
  sun: Sun,
  moon: Moon,
  rapat: Rows3,
  lega: Rows2,
  command: Command,
  search: Search,
  enter: CornerDownLeft,
  naik: ArrowUp,
  turun: ArrowDown,
  urut: ArrowUpDown,
  buka: ChevronRight,
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  hapus: Trash2,
  mcp: Plug,
  data: Database,
  sinkron: RefreshCw,
} satisfies Record<string, LucideIcon>;

export type NamaIkon = keyof typeof IKON;

/** Ikon selalu dekoratif; artinya ada di teks atau aria-label di sebelahnya. */
export function Icon({ name, size = 16 }: { name: NamaIkon; size?: number }) {
  const Komponen = IKON[name];
  return <Komponen className="icon" size={size} strokeWidth={1.6} aria-hidden="true" />;
}

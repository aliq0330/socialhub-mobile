import type { VideoCard } from '../../engine/youtube';

export interface BrowserProps {
  /** How many wait already. */
  count: number;
  full: boolean;
  inList: (video: string) => boolean;
  /** The reason why it did not work, or null. */
  onAdd: (card: VideoCard) => Promise<string | null>;
  onClose: () => void;
}

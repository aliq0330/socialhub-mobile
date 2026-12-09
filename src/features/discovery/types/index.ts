export interface ExploreCategory {
  id: string;
  title: string;
  description: string;
  icon: string;
  accent: number;
  /** Module that must be available for this tile to be shown. */
  moduleId: string;
  href: string;
}

export interface TrendingTopic {
  id: string;
  label: string;
  postCount: number;
}

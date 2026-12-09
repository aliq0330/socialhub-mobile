export interface Friend {
  id: string;
  displayName: string;
  handle: string;
  online: boolean;
  /** What they are doing right now, if anything. */
  activity?: string;
}

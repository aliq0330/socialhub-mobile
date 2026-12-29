import { StatsCard } from './components/StatsCard';

/** On the game's own page: my Okey numbers and last matches. */
export function OkeyStats({ me }: { me: string | null }) {
  return <StatsCard userId={me} />;
}

import { Segmented, type SegmentedOption } from './Segmented';

export type TabOption<T extends string> = SegmentedOption<T>;

interface TabsProps<T extends string> {
  options: ReadonlyArray<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
}

/** In-screen sections (creator, community, rewards): the same pill control as `Segmented`. */
export function Tabs<T extends string>({ options, value, onChange }: TabsProps<T>) {
  return <Segmented options={options} value={value} onChange={onChange} />;
}

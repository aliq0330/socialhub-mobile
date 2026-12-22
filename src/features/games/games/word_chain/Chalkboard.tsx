import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { ROW_HEIGHT, boardFit, chainRows, letterX, linkPath, type ChainRow } from './chain';
import type { WordLang } from './rules';

interface Props {
  lang: WordLang;
  /** The whole visible history, oldest first, with the chalk colour of its writer. */
  words: readonly { w: string; color: string }[];
  /** Words written before the first of `words` (the board keeps their left/right rhythm). */
  before: number;
  width: number;
  height: number;
  /** What the open row shows: the letters typed so far, or the letter to start with. Null when the game waits for nobody. */
  open: { letters: string; color: string } | null;
}

/** The last words that fit, chained letter to letter, and the open row where the next word appears. Read out as one sentence. */
export const Chalkboard = memo(function Chalkboard({ lang, words, before, width, height, open }: Props) {
  const { colors, typography } = useTheme();
  const last = words.slice(-boardFit(height, !!open));
  const start = before + words.length - last.length;
  const count = last.length + (open ? 1 : 0);
  const top = Math.max(4, (height - count * ROW_HEIGHT) / 2);
  const all = chainRows(lang, [...last.map((w) => w.w), ...(open ? [open.letters || '?'] : [])], width, 22, top, start);
  const rows = all.slice(0, last.length);
  const next = open ? all[last.length] : undefined;
  const links: ChainRow[] = next ? [...rows, next] : rows;
  const chalk = { fontFamily: typography.title.fontFamily };
  // The open row leaves room for the letters still to come.
  const dashes = next && next.x < width / 2 ? Array.from({ length: Math.max(0, Math.min(5, Math.floor((width - 44) / next.cell)) - next.letters.length) }, (_, i) => next.letters.length + i) : [];

  return (
    <View style={{ width, height }} accessible accessibilityLabel={last.map((w) => w.w).join(', ')}>
      <Svg width={width} height={height} style={{ position: 'absolute' }}>
        {links.slice(1).map((r, i) => <Path key={i} d={linkPath(links[i]!, r)} stroke={colors.textMuted} strokeWidth={2.4} strokeLinecap="round" fill="none" strokeDasharray={next && i === links.length - 2 ? '5 7' : undefined} />)}
        {rows.map((r, i) => <Circle key={i} cx={letterX(r, r.link)} cy={r.y} r={Math.min(17, r.cell * 0.66)} stroke={last[i]!.color} strokeWidth={2.4} fill="none" />)}
        {next && open ? <Circle cx={letterX(next, 0)} cy={next.y} r={17} stroke={open.color} strokeWidth={3} fill="none" /> : null}
        {next ? dashes.map((i) => <Path key={i} d={`M${next.x + next.cell * i + 4} ${next.y + 13}h${next.cell - 8}`} stroke={colors.borderStrong} strokeWidth={2.4} strokeLinecap="round" />) : null}
      </Svg>
      {all.map((r, i) =>
        r.letters.map((ch, k) => (
          <Text
            key={`${i}-${k}`}
            allowFontScaling={false}
            style={[chalk, { position: 'absolute', left: r.x + r.cell * k - 6, top: r.y - 20, width: r.cell + 12, textAlign: 'center', fontSize: Math.min(31, r.cell * 1.18), lineHeight: 40, color: i < last.length ? last[i]!.color : (open?.color ?? colors.text) }]}
          >
            {ch}
          </Text>
        )),
      )}
    </View>
  );
});

import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import type { Role } from '../engine/engine';
import { SEALS } from '../skins';

const TINT: Readonly<Record<Role, [string, string]>> = {
  villager: ['#6F8F4E', '#33491F'], vampire: ['#C02A40', '#3C0713'], seer: ['#5A5BD6', '#1D1550'], doctor: ['#2E9C93', '#0C3B3B'], hunter: ['#C0782B', '#4A2708'], jester: ['#C24BA8', '#43113C'],
};
export const roleColor = (r: Role): string => TINT[r][0];
const SKIN = '#F2CDA8';
const DARK = '#1A1024';

function Figure({ role }: { role: Role }) {
  switch (role) {
    case 'vampire': return (
      <>
        <Path d="M50 98L8 104V66Q18 52 30 56L50 72L70 56Q82 52 92 66V104Z" fill="#7E1226" /><Path d="M28 58L22 34L42 60ZM72 58L78 34L58 60Z" fill="#5A0A1A" />
        <Path d="M30 34Q30 12 50 12T70 34Q70 60 50 66Q30 60 30 34Z" fill="#E9E3EE" /><Path d="M29 38Q26 8 50 8T71 38Q66 22 58 24L50 32L42 24Q34 22 29 38Z" fill={DARK} />
        <Path d="M36 38L46 41M64 38L54 41" stroke={DARK} strokeWidth={2.6} strokeLinecap="round" /><Circle cx={42} cy={44} r={2.8} fill="#C8102E" /><Circle cx={58} cy={44} r={2.8} fill="#C8102E" />
        <Path d="M41 53Q50 58 59 53L57 56L55.5 61L53.5 56.5H46.5L44.5 61L43 56Z" fill="#FFFFFF" stroke="#7E1226" strokeWidth={1} />
      </>
    );
    case 'seer': return (
      <>
        <Path d="M50 4Q88 20 84 104H16Q12 20 50 4Z" fill="#33277F" /><Path d="M50 14Q74 26 70 66H30Q26 26 50 14Z" fill="#1B1446" />
        <Path d="M36 40Q36 26 50 26T64 40Q64 58 50 62Q36 58 36 40Z" fill={SKIN} /><Path d="M41 42Q44 39 47 42M53 42Q56 39 59 42" stroke={DARK} strokeWidth={2} fill="none" strokeLinecap="round" /><Path d="M46 52Q50 55 54 52" stroke={DARK} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        <Circle cx={50} cy={82} r={16} fill="#9FD8FF" opacity={0.9} /><Circle cx={44} cy={76} r={4.5} fill="#FFFFFF" opacity={0.85} /><Path d="M40 84Q50 74 60 84Q50 92 40 84Z" fill="#FFFFFF" opacity={0.55} /><Circle cx={50} cy={84} r={3.4} fill="#33277F" />
        <Path d="M34 98H66L70 106H30Z" fill="#E8B84A" /><Path d="M50 14L52 19L57 19L53 22L55 27L50 24L45 27L47 22L43 19L48 19Z" fill="#FFD86B" />
      </>
    );
    case 'doctor': return (
      <>
        <Path d="M50 66Q86 68 88 106H12Q14 68 50 66Z" fill="#F3F7F6" /><Path d="M42 68L50 84L58 68Z" fill="#2E9C93" />
        <Path d="M32 36Q32 14 50 14T68 36Q68 60 50 66Q32 60 32 36Z" fill={SKIN} /><Path d="M31 34Q28 10 50 9T69 34Q64 20 50 21T31 34Z" fill="#8C8F98" />
        <Circle cx={42} cy={40} r={6.5} fill="#FFFFFF" fillOpacity={0.5} stroke={DARK} strokeWidth={1.8} /><Circle cx={58} cy={40} r={6.5} fill="#FFFFFF" fillOpacity={0.5} stroke={DARK} strokeWidth={1.8} /><Path d="M48.5 40H51.5" stroke={DARK} strokeWidth={1.8} />
        <Circle cx={42} cy={40} r={2} fill={DARK} /><Circle cx={58} cy={40} r={2} fill={DARK} /><Path d="M38 52Q50 48 62 52Q56 58 50 54Q44 58 38 52Z" fill="#8C8F98" />
        <Path d="M66 80H76V74H82V80H88V86H82V92H76V86H66Z" fill="#E5484D" />
      </>
    );
    case 'hunter': return (
      <>
        <Path d="M50 66Q84 68 88 106H12Q16 68 50 66Z" fill="#6B4A22" /><Path d="M36 68L62 106" stroke="#3A230C" strokeWidth={6} />
        <Path d="M32 38Q32 18 50 18T68 38Q68 60 50 66Q32 60 32 38Z" fill={SKIN} /><Path d="M34 48Q36 66 50 68T66 48Q58 56 50 53Q42 56 34 48Z" fill="#7A4320" />
        <Circle cx={42} cy={41} r={2.4} fill={DARK} /><Circle cx={58} cy={41} r={2.4} fill={DARK} /><Path d="M12 30Q50 14 88 30Q70 34 66 30L62 8Q50 2 38 8L34 30Q28 34 12 30Z" fill="#4F6A33" /><Path d="M64 14Q80 4 84 -4Q74 2 62 8Z" fill="#E5484D" />
        <G transform="rotate(-28 78 78)"><Rect x={75} y={44} width={5} height={62} rx={2} fill="#3A230C" /><Path d="M58 58Q77 40 97 58" stroke="#D9B26A" strokeWidth={4} fill="none" /><Path d="M58 58H97" stroke="#F3E7CF" strokeWidth={1.3} /></G>
      </>
    );
    case 'jester': return (
      <>
        <Path d="M50 66Q84 70 86 106H14Q16 70 50 66Z" fill="#7A2BB5" /><Path d="M50 66Q84 70 86 106H50Z" fill="#F0B429" />
        <Path d="M32 40Q32 22 50 22T68 40Q68 60 50 66Q32 60 32 40Z" fill="#F7EDE6" /><Path d="M30 38Q12 40 8 20Q22 26 32 20Q40 8 50 22Q60 8 68 20Q78 26 92 20Q88 40 70 38Q60 26 50 30Q40 26 30 38Z" fill="#7A2BB5" /><Path d="M50 22Q60 8 68 20Q78 26 92 20Q88 40 70 38Q60 26 50 30Z" fill="#F0B429" />
        <Circle cx={8} cy={20} r={4} fill="#FFE08A" /><Circle cx={92} cy={20} r={4} fill="#FFE08A" /><Path d="M42 38V48M58 38V48" stroke="#C24BA8" strokeWidth={2.4} /><Circle cx={42} cy={43} r={2.6} fill={DARK} /><Circle cx={58} cy={43} r={2.6} fill={DARK} /><Circle cx={50} cy={49} r={3.6} fill="#E5484D" />
        <Path d="M38 53Q50 65 62 53" stroke="#E5484D" strokeWidth={2.6} fill="none" strokeLinecap="round" /><Path d="M34 70L42 80L50 70L58 80L66 70" stroke="#FFFFFF" strokeWidth={3} fill="none" />
      </>
    );
    default: return (
      <>
        <Path d="M50 66Q84 68 88 106H12Q16 68 50 66Z" fill="#8A6A3C" /><Path d="M40 67H60V106H40Z" fill="#E7D9B5" />
        <Path d="M32 40Q32 20 50 20T68 40Q68 60 50 66Q32 60 32 40Z" fill={SKIN} /><Path d="M6 32Q50 12 94 32Q72 38 66 32Q64 8 50 8T34 32Q28 38 6 32Z" fill="#E3B95A" /><Path d="M34 29Q50 22 66 29" stroke="#A3372C" strokeWidth={4} fill="none" />
        <Circle cx={42} cy={43} r={2.4} fill={DARK} /><Circle cx={58} cy={43} r={2.4} fill={DARK} /><Path d="M43 53Q50 58 57 53" stroke={DARK} strokeWidth={2} fill="none" strokeLinecap="round" /><Circle cx={36} cy={50} r={3} fill="#E88A74" opacity={0.6} /><Circle cx={64} cy={50} r={3} fill="#E88A74" opacity={0.6} />
        <Path d="M80 40V104M72 24V38Q72 42 80 42T88 38V24M80 24V42" stroke="#5B3B18" strokeWidth={3.4} fill="none" strokeLinecap="round" />
      </>
    );
  }
}

/** Portrait of a role. */
export const RoleArt = memo(function RoleArt({ role, size }: { role: Role; size: number }) {
  const [a, b] = TINT[role];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 106">
      <Defs><LinearGradient id={`role${role}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient></Defs>
      <Rect width={100} height={106} rx={10} fill={`url(#role${role})`} />
      <Figure role={role} />
    </Svg>
  );
});

/** The card a player gets: portrait, name, what to do. */
export function RoleCard({ role, width }: { role: Role; width: number }) {
  const t = useT();
  const { colors, radius } = useTheme();
  return (
    <View style={{ width, borderRadius: radius.lg, borderWidth: 3, borderColor: TINT[role][0], backgroundColor: colors.surface, padding: 8, gap: 6, alignItems: 'center' }} accessible accessibilityLabel={`${t(`arcade.vampire.role_${role}`)}. ${t(`arcade.vampire.about_${role}`)}`}>
      <RoleArt role={role} size={width - 22} />
      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text }}>{t(`arcade.vampire.role_${role}`)}</Text>
      <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t(`arcade.vampire.about_${role}`)}</Text>
    </View>
  );
}

const BAT = 'M25 12L22 7L20 12C14 2 6 4 0 8C6 10 7 14 8 18C13 14 17 16 20 22L25 28L30 22C33 16 37 14 42 18C43 14 44 10 50 8C44 4 36 2 30 12L28 7Z';

/** The drawing on a card back from the store, 100 x 100. */
function Seal({ kind, size }: { kind: string; size: number }) {
  const s = SEALS[kind];
  if (!s) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={46} fill="none" stroke={s.edge} strokeWidth={3} /><Circle cx={50} cy={50} r={40} fill="none" stroke={s.edge} strokeWidth={1} />
      {s.art === 'bat' ? <><Circle cx={50} cy={46} r={22} fill={s.second} /><Path d={BAT} fill={s.ink} transform="translate(12 34) scale(1.52)" /><Path d={BAT} fill={s.ink} transform="translate(20 18) scale(0.44)" /><Path d={BAT} fill={s.ink} transform="translate(60 72) scale(0.4)" /></>
        : s.art === 'rose' ? <><Path d="M50 60C48 72 50 82 56 88M51 72C40 66 34 70 30 76C38 80 46 80 51 72M52 76C62 70 68 74 72 80C64 84 56 83 52 76" stroke={s.second} strokeWidth={3} fill={s.second} strokeLinecap="round" /><Circle cx={50} cy={40} r={21} fill={s.ink} /><Path d="M50 40C46 34 54 30 58 36C62 44 50 52 42 46C32 38 40 24 54 24C68 24 74 40 66 52C58 62 40 62 32 50" stroke={s.ground} strokeWidth={3} fill="none" strokeLinecap="round" /></>
          : s.art === 'arch' ? <><Path d="M26 82V46C26 28 40 20 50 12C60 20 74 28 74 46V82Z" fill="none" stroke={s.ink} strokeWidth={4} /><Path d="M50 14V82M26 50H74M38 82V56A12 12 0 0 1 62 56V82" stroke={s.ink} strokeWidth={2.4} fill="none" /><Circle cx={50} cy={38} r={8} fill={s.second} /><Path d="M34 82V64M66 82V64" stroke={s.second} strokeWidth={3} /></>
            : <><Path d="M24 66L18 32L36 46L50 22L64 46L82 32L76 66Z" fill={s.ink} stroke={s.second} strokeWidth={2} strokeLinejoin="round" /><Path d="M24 72H76" stroke={s.ink} strokeWidth={6} strokeLinecap="round" />{[18, 50, 82].map((x, i) => <Circle key={x} cx={x} cy={i === 1 ? 19 : 29} r={4.6} fill={s.second} />)}{[34, 50, 66].map((x) => <Circle key={x} cx={x} cy={58} r={3.4} fill={s.second} />)}</>}
    </Svg>
  );
}

/** The same card from behind. `seal` = the drawing on it (settings / store). */
export function CardBehind({ width, height, seal = 'moon' }: { width: number; height: number; seal?: string }) {
  const { colors, radius } = useTheme();
  const own = SEALS[seal];
  return (
    <View style={{ width, height, borderRadius: radius.lg, borderWidth: 3, borderColor: own?.edge ?? colors.primary, backgroundColor: own?.ground ?? colors.heroBg, alignItems: 'center', justifyContent: 'center' }}>
      {own ? <Seal kind={seal} size={width * 0.72} /> : (
      <Svg width={width * 0.6} height={width * 0.6} viewBox="0 0 100 100"><Circle cx={50} cy={50} r={46} fill="none" stroke={colors.primary} strokeWidth={3} /><Path d="M62 20A32 32 0 1 0 80 66A26 26 0 1 1 62 20Z" fill={colors.warning} /><Path d="M58 48L54 42L52 48C45 38 36 40 29 44C36 46 37 50 38 54C43 50 47 52 50 57L58 66L66 57C69 52 73 50 78 54C79 50 80 46 87 44C80 40 71 38 64 48L62 42Z" fill={colors.primary} transform="translate(-8 0)" /></Svg>
      )}
    </View>
  );
}

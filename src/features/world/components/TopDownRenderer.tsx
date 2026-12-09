import { memo } from 'react';
import Svg, { Circle, G, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/core/theme';

import type { RenderPlayer } from '../engine/playerManager';
import type { WorldRendererProps } from '../rendering/rendererRegistry';
import { useT } from '@/core/i18n';

const BASE_SCALE = 22; // pixels per metre at zoom 1

const EMOTE_ICON: Record<string, string> = { wave: '👋', dance: '💃', clap: '👏', laugh: '😂', cry: '😢', celebrate: '🎉', sit: '' };

function colorFor(userId: string, accents: readonly string[]): string {
  let h = 0;
  for (let i = 0; i < userId.length; i += 1) h = (h * 31 + userId.charCodeAt(i)) | 0;
  return accents[Math.abs(h) % accents.length]!;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/**
 * 2D top-down view of the world. Avatars are drawn as coloured discs with initials (the "fallback avatar"):
 * real avatar art is not rendered in the world yet. The camera follows the local player and can rotate/zoom.
 */
function TopDownRendererBase({ layout, frame, camera, width, height, selectedUserId, onSelectPlayer }: WorldRendererProps) {
  const t = useT();
  const { colors } = useTheme();
  const scale = BASE_SCALE * camera.zoom;
  const yawDeg = (camera.yaw * 180) / Math.PI;
  const self = frame.self;
  const b = layout.bounds;
  const floor = layout.theme === 'water' ? colors.info : layout.theme === 'outdoor' ? colors.success : colors.surfaceSecondary;
  const players: RenderPlayer[] = [...frame.others, self];

  return (
    <Svg width={width} height={height} accessibilityLabel={t('multiplayer.topDownRendererBase.virtualWorldTopDownView')}>
      <Rect x={0} y={0} width={width} height={height} fill={colors.background} />
      <G transform={`translate(${width / 2} ${height * 0.58}) scale(${scale}) rotate(${-yawDeg}) translate(${-self.x} ${self.z})`}>
        <Rect x={b.minX} y={-b.maxZ} width={b.maxX - b.minX} height={b.maxZ - b.minZ} fill={floor} opacity={0.35} />
        {layout.colliders.map((c, i) => (
          <Rect key={`c${i}`} x={c.minX} y={-c.maxZ} width={c.maxX - c.minX} height={c.maxZ - c.minZ} fill={colors.border} />
        ))}
        {layout.seats.map((s) => (
          <Circle key={s.id} cx={s.x} cy={-s.z} r={0.35} fill="none" stroke={colors.textMuted} strokeWidth={0.08} />
        ))}
        {layout.interactionPoints.map((p) => (
          <G key={p.id} transform={`translate(${p.x} ${-p.z}) rotate(${yawDeg})`}>
            <Circle r={p.radius * 0.5} fill={colors.primarySoft} stroke={colors.primary} strokeWidth={0.06} />
            <SvgText y={p.radius * 0.5 + 0.7} fontSize={0.6} fill={colors.textSecondary} textAnchor="middle">
              {p.label}
            </SvgText>
          </G>
        ))}
        {players.map((p) => {
          const color = p.isSelf ? colors.primary : colorFor(p.userId, colors.accents);
          const icon = EMOTE_ICON[p.animation] ?? '';
          const selected = selectedUserId === p.userId;
          return (
            <G
              key={p.userId}
              transform={`translate(${p.x} ${-p.z}) rotate(${yawDeg})`}
              onPress={p.isSelf || !onSelectPlayer ? undefined : () => onSelectPlayer(p.userId)}
            >
              {selected ? <Circle r={0.75} fill="none" stroke={colors.primary} strokeWidth={0.08} /> : null}
              <Circle r={p.movement === 'sit' ? 0.34 : 0.45} fill={color} stroke={p.isSelf ? colors.text : 'none'} strokeWidth={0.07} />
              <SvgText y={0.17} fontSize={0.42} fill={colors.onAccent} textAnchor="middle" fontWeight="bold">
                {initials(p.info.displayName)}
              </SvgText>
              <SvgText y={-0.85} fontSize={0.5} fill={colors.text} textAnchor="middle">
                {p.info.displayName.length > 14 ? `${p.info.displayName.slice(0, 13)}…` : p.info.displayName}
              </SvgText>
              {icon ? (
                <SvgText y={-1.5} fontSize={0.8} textAnchor="middle">
                  {icon}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </G>
    </Svg>
  );
}

export const TopDownRenderer = memo(TopDownRendererBase);

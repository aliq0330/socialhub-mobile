/** Parts of the 3D room view that another module's room (world/stage.ts) uses too, so that people, tags and quality are the same everywhere. */
export { chooseDetail } from '@/shared/venue/camera';
export { arrangeTags, tagAt, type TagSpot } from './rendering/three/labelHit';
export { createAutoQuality, profileFor, surfaceSize, type QualityLevel, type QualitySetting } from './rendering/three/quality';
export { avatarHeightM, clipFor, defaultAvatarFor, sceneYaw, standInColors } from './rendering/three/roomAvatars';
export { standInGeometry } from './rendering/three/standIn';
export { ReactionArt } from '@/shared/venue/EmoteArt';
export type { WorldRendererProps } from './rendering/rendererRegistry';
export type { RenderPlayer } from './engine/playerManager';
export type { RenderState, WorldEngine } from './engine/worldEngine';
export { createPlayerState, seatToOffer, sitAt, standUp, stepPlayer } from './engine/movement';
export { pinchZoom, tiltPitch, turnYaw } from '@/shared/venue/camera';
export { findPath, isOpen } from './engine/pathfinding';

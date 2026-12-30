import type { SupabaseClient } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';
import { newId } from '@/shared/utils/id';
import { fail, ok, type ServiceResult } from '@/shared/utils/result';

import type { GameAction } from '../engine/types';
import { mapGameError } from '../services/errors';
import { functionErrorCode } from '../services/supabase/supabaseGamesService';

import type { Picks } from './engine/kinds';
import { mapBoard, mapCard, mapPicture, mapSheets, mapTape, type ChatBoard, type ChatCard, type ChatPicture, type ChatSheets, type WatchedTape } from './engine/wire';

type Client = Pick<SupabaseClient, 'rpc' | 'functions'>;

/** The games of a chat (docs/CHAT-GAMES.md). Every answer is the server's; the phone never says who won or how many points a throw was. */
export class ChatGamesService {
  private readonly client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  private async rpc<T>(name: string, args: Record<string, unknown>, map: (raw: unknown) => T): Promise<ServiceResult<T>> {
    try {
      const { data, error } = await this.client.rpc(name, args);
      if (error) {
        const e = mapGameError(error);
        return fail<T>(e.code, e.message);
      }
      return ok(map(data));
    } catch (error) {
      const e = mapGameError(error);
      return fail<T>(e.code, e.message);
    }
  }

  board = (conversationId: string): Promise<ServiceResult<ChatBoard>> => this.rpc('chat_game_board', { cid: conversationId }, mapBoard);
  /** `clientId` is also the id of the message: the same tap sent twice makes one game. */
  create = (conversationId: string, gameId: string, words: string, clientId: string, picks: Picks | null = null): Promise<ServiceResult<string>> =>
    this.rpc('chat_game_create', { cid: conversationId, game: gameId, words, client_id: clientId, picks }, (raw) => String((raw as { id?: unknown } | null)?.id ?? clientId));
  card = (messageId: string): Promise<ServiceResult<ChatCard>> => this.rpc('chat_game_state', { message: messageId }, mapCard);
  picture = (messageId: string): Promise<ServiceResult<ChatPicture>> => this.rpc('chat_game_picture', { message: messageId }, mapPicture);
  join = (messageId: string): Promise<ServiceResult<ChatCard>> => this.rpc('chat_game_join', { message: messageId }, mapCard);
  resign = (messageId: string): Promise<ServiceResult<ChatCard>> => this.rpc('chat_game_resign', { message: messageId }, mapCard);
  nudge = (messageId: string): Promise<ServiceResult<ChatCard>> => this.rpc('chat_game_nudge', { message: messageId }, mapCard);
  sheets = (messageId: string): Promise<ServiceResult<ChatSheets>> => this.rpc('chat_game_sheets', { message: messageId }, mapSheets);
  tape = (messageId: string, userId: string): Promise<ServiceResult<WatchedTape>> => this.rpc('chat_game_tape', { message: messageId, player: userId }, mapTape);

  /** One move, or (without one) the deal and a clock that ran out: judged by the function `game-referee`. */
  async judge(messageId: string, move: { actionId: string; action: GameAction } | null): Promise<ServiceResult<{ error: string | null; picture: ChatPicture | null }>> {
    type Out = { error: string | null; picture: ChatPicture | null };
    try {
      const { data, error } = await this.client.functions.invoke('game-referee', { body: move ? { chat: messageId, action_id: move.actionId, action: move.action } : { chat: messageId } });
      if (error) {
        const code = await functionErrorCode(error);
        const e = mapGameError(code ? { message: code } : error);
        return fail<Out>(e.code, e.message);
      }
      const d = (data ?? {}) as { error?: unknown; state?: unknown };
      return ok({ error: typeof d.error === 'string' ? d.error : null, picture: d.state ? mapPicture(d.state) : null });
    } catch (error) {
      const e = mapGameError(error);
      return fail<Out>(e.code, e.message);
    }
  }
}

/** The one place that chooses the backend; null = no backend, and then the chat has no games. */
export const chatGames: ChatGamesService | null = isSupabaseConfigured && supabase && supabaseConfig.configured ? new ChatGamesService(supabase) : null;

export const newChatGameId: () => string = newId;

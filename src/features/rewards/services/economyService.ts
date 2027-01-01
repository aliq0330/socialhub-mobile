import type { SupabaseClient } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';
import { newId } from '@/shared/utils/id';
import { fail, ok, type ServiceResult } from '@/shared/utils/result';

import { SeenAnswers } from '@/shared/utils/seen';

import { readyMissions, waitingOf } from '../engine/economy';
import { mapRewardError } from '../engine/errors';
import {
  mapAchievements, mapBag, mapChatGift, mapClaim, mapDailyLogin, mapEconomyMe, mapGameCareer, mapGiftCatalog, mapGiftPage, mapLeaderboard, mapLoginClaim, mapMissions, mapMissionsWaiting, mapPublicEconomy,
  mapPurchase, mapRewardFeedback, mapScopeItems, mapSeasonInfo, mapStoreOffers, mapWalletPage,
} from '../engine/economyMappers';
import type {
  AchievementEntry, Bag, BoardKind, BoardPeriod, ChatGift, ClaimResult, DailyLogin, EconomyMe, GameCareer, GiftDef, GiftPage, Leaderboard, LoginClaim, MissionBoard, MissionsWaiting, PublicEconomy,
  PurchaseResult, RewardFeedbackData, ScopeItems, SeasonInfo, StoreOffers, WalletPage,
} from '../types/economy';

/**
 * The phase-8 economy (progression, wallet, items, store, missions, achievements, login, boards, seasons, gifts, showcase). Every number is
 * read from, and every change is made by, a SECURITY DEFINER function on the server: the phone sends ids and request ids, never amounts.
 * Reads throw a mapped error (queries); actions return a ServiceResult (buttons).
 */
export interface EconomyService {
  me(): Promise<EconomyMe>;
  career(gameId: string): Promise<GameCareer>;
  items(scope: string): Promise<ScopeItems>;
  /** What I own in all games together. */
  bag(): Promise<Bag>;
  missions(scope: string | null): Promise<MissionBoard>;
  /** In which games finished missions wait to be taken, and how many. */
  missionsWaiting(): Promise<MissionsWaiting>;
  achievements(scope: string | null): Promise<AchievementEntry[]>;
  dailyLogin(): Promise<DailyLogin>;
  wallet(limit: number, before: number | null): Promise<WalletPage>;
  leaderboard(scope: string, board: BoardKind, period: BoardPeriod, limit: number, offset: number): Promise<Leaderboard>;
  season(scope: string): Promise<SeasonInfo>;
  giftCatalog(): Promise<GiftDef[]>;
  giftHistory(direction: 'all' | 'sent' | 'received', limit: number, before: string | null): Promise<GiftPage>;
  publicProfile(userId: string): Promise<PublicEconomy | null>;
  reward(sessionId: string): Promise<RewardFeedbackData | null>;
  offers(scope: string): Promise<StoreOffers>;
  /** `expected` = the price on the screen: when the day's price has changed meanwhile, the server charges nothing and says so. */
  purchase(itemId: string, requestId: string, expected?: number): Promise<ServiceResult<PurchaseResult>>;
  purchaseSet(scope: string, requestId: string, expected: number): Promise<ServiceResult<PurchaseResult>>;
  equip(itemId: string, scope: string | null): Promise<ServiceResult<void>>;
  unequip(scope: string, slot: string): Promise<ServiceResult<void>>;
  claimMission(missionId: string): Promise<ServiceResult<ClaimResult>>;
  claimLogin(): Promise<ServiceResult<LoginClaim>>;
  sendGift(recipient: string, giftId: string, requestId: string, note: string | null): Promise<ServiceResult<{ replayed: boolean; balance: number }>>;
  /** The same gift with a card in a chat both are in (docs/CHAT-GAMES.md); `requestId` is also the id of the message. */
  sendGiftInChat(conversationId: string, recipient: string, giftId: string, requestId: string, note: string | null, words: string): Promise<ServiceResult<{ replayed: boolean; balance: number }>>;
  /** A row of the same gift to somebody in the same game room: `total` is how many it is by now, and only the new ones are paid (docs/MATCH-TALK.md). */
  sendGiftInRoom(roomId: string, recipient: string, giftId: string, total: number, requestId: string): Promise<ServiceResult<{ total: number; balance: number }>>;
  chatGift(messageId: string): Promise<ChatGift>;
  markGiftsSeen(): Promise<ServiceResult<void>>;
  acceptGift(senderId: string, giftRequestId: string): Promise<ServiceResult<void>>;
  setShowcase(items: string[]): Promise<ServiceResult<void>>;
}

type Rpc = Pick<SupabaseClient, 'rpc'>;

function mapGiftSent(raw: unknown): { replayed: boolean; balance: number } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { replayed?: unknown; balance?: unknown };
  return { replayed: r.replayed === true, balance: typeof r.balance === 'number' ? r.balance : 0 };
}

export class SupabaseEconomyService implements EconomyService {
  private readonly client: Rpc;
  private readonly seen = new SeenAnswers();
  private oldServer = false;

  constructor(client: Rpc) {
    this.client = client;
  }

  private async read<T>(fn: string, args: Record<string, unknown> | undefined, map: (raw: unknown) => T, client: Rpc = this.client): Promise<T> {
    let res;
    try {
      res = await client.rpc(fn, args);
    } catch (error) {
      throw new Error(mapRewardError(error).message);
    }
    if (res.error) throw new Error(mapRewardError(res.error).message);
    return map(res.data);
  }

  /** A long list the server sends again only when it has changed (`economy_seen`). */
  private changed<T>(what: string, old: string, scope: string | null, map: (raw: unknown) => T): Promise<T> {
    const client = { rpc: () => this.seen.ask(this.client, 'economy_seen', { what, scope }, { name: old, args: { scope } }) } as unknown as Rpc;
    return this.read(old, { scope }, map, client);
  }

  private async act<T>(fn: string, args: Record<string, unknown> | undefined, map: (raw: unknown) => T): Promise<ServiceResult<T>> {
    try {
      const { data, error } = await this.client.rpc(fn, args);
      if (error) {
        const e = mapRewardError(error);
        return fail(e.code, e.message);
      }
      return ok(map(data));
    } catch (error) {
      const e = mapRewardError(error);
      return fail(e.code, e.message);
    }
  }

  me = () => this.read('economy_me', undefined, mapEconomyMe);
  career = (gameId: string) => this.read('game_career', { gid: gameId }, mapGameCareer);
  items = (scope: string) => this.changed('items', 'economy_items', scope, mapScopeItems);
  bag = () => this.read('my_bag', undefined, mapBag);
  missions = (scope: string | null) => this.changed('missions', 'mission_list', scope, mapMissions);
  achievements = (scope: string | null) => this.changed('achievements', 'achievement_list', scope, mapAchievements);
  missionsWaiting = async (): Promise<MissionsWaiting> => {
    if (!this.oldServer) {
      const { data, error } = await Promise.resolve(this.client.rpc('missions_waiting')).catch((e: unknown) => ({ data: null, error: e as { code?: string } }));
      if (!error) return mapMissionsWaiting(data);
      if (error.code !== 'PGRST202') throw new Error(mapRewardError(error).message);
      this.oldServer = true;
    }
    // Before migration 20270203000000: counted from the list of every mission.
    return waitingOf(readyMissions(await this.missions(null)));
  };
  dailyLogin = () => this.read('daily_login_status', undefined, mapDailyLogin);
  wallet = (limit: number, before: number | null) => this.read('wallet_history', { lim: limit, before }, mapWalletPage);
  leaderboard = (scope: string, board: BoardKind, period: BoardPeriod, limit: number, offset: number) =>
    this.read('leaderboard_get', { scope, board, period, lim: limit, off: offset }, mapLeaderboard);
  season = (scope: string) => this.read('season_info', { scope }, mapSeasonInfo);
  giftCatalog = () => this.read('gift_catalog_list', undefined, mapGiftCatalog);
  giftHistory = (direction: 'all' | 'sent' | 'received', limit: number, before: string | null) => this.read('gift_history', { direction, lim: limit, before }, mapGiftPage);
  publicProfile = (userId: string): Promise<PublicEconomy | null> => this.read('economy_public_profile', { target: userId }, mapPublicEconomy);
  reward = (sessionId: string) => this.read('game_my_reward', { sid: sessionId }, mapRewardFeedback);

  offers = (scope: string) => this.read('store_offers', { scope }, mapStoreOffers);
  purchase = (itemId: string, requestId: string, expected?: number) =>
    expected === undefined ? this.act('store_purchase', { item: itemId, request: requestId }, mapPurchase) : this.act('store_buy', { item: itemId, request: requestId, expected }, mapPurchase);
  purchaseSet = (scope: string, requestId: string, expected: number) => this.act('store_buy_set', { scope, request: requestId, expected }, mapPurchase);
  equip = (itemId: string, scope: string | null) => this.act('inventory_equip', { item: itemId, scope }, () => undefined);
  unequip = (scope: string, slot: string) => this.act('inventory_unequip', { scope, slot }, () => undefined);
  claimMission = (missionId: string) => this.act('mission_claim', { mission: missionId }, mapClaim);
  claimLogin = () => this.act('daily_login_claim', undefined, mapLoginClaim);
  sendGift = (recipient: string, giftId: string, requestId: string, note: string | null) =>
    this.act('gift_send', { recipient, gift: giftId, request: requestId, note }, mapGiftSent);
  sendGiftInChat = (conversationId: string, recipient: string, giftId: string, requestId: string, note: string | null, words: string) =>
    this.act('chat_gift_send', { cid: conversationId, recipient, gift: giftId, request: requestId, note, words }, mapGiftSent);
  sendGiftInRoom = (roomId: string, recipient: string, giftId: string, total: number, requestId: string) =>
    this.act('game_gift_send', { room: roomId, recipient, gift: giftId, total, request: requestId }, (raw) => {
      const r = (raw && typeof raw === 'object' ? raw : {}) as { total?: unknown; balance?: unknown };
      return { total: typeof r.total === 'number' ? r.total : total, balance: typeof r.balance === 'number' ? r.balance : 0 };
    });
  chatGift = (messageId: string) => this.read('chat_gift_state', { message: messageId }, mapChatGift);
  markGiftsSeen = () => this.act('gift_mark_seen', undefined, () => undefined);
  acceptGift = (senderId: string, giftRequestId: string) => this.act('gift_accept', { sender: senderId, gift_request: giftRequestId }, () => undefined);
  setShowcase = (items: string[]) => this.act('showcase_set', { items }, () => undefined);
}

/** The one place that chooses the backend; null = no backend (the screens say so instead of showing made-up numbers). */
export const economyService: EconomyService | null =
  isSupabaseConfigured && supabase && supabaseConfig.configured ? new SupabaseEconomyService(supabase) : null;

/** A fresh request id (idempotency key of one purchase / gift attempt). Not a secret. */
export const newRequestId: () => string = newId;

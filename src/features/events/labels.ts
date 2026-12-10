import { translate } from '../../core/i18n/translate.ts';
import type { IconName } from '@/shared/components';
import type { DraftIssue, PrimaryAction, HostAction } from './engine/rules.ts';
import type { EventAccess, EventCategory, EventRole, EventStatus, EventTab, JoinMode, ParticipantStatus } from './engine/types.ts';

/** Label tables use getters so the text follows the language at the moment it is read (never at import time). */
export const CATEGORY_LABEL: Record<EventCategory, string> = {
  get concert() { return translate('events.categories.concert'); },
  get dj_party() { return translate('events.categories.djParty'); },
  get music() { return translate('events.categories.music'); },
  get gaming() { return translate('events.categories.gaming'); },
  get social() { return translate('events.categories.social'); },
  get community_meeting() { return translate('events.categories.communityMeeting'); },
  get voice_chat() { return translate('events.categories.voiceChat'); },
  get movie_night() { return translate('events.categories.movieNight'); },
  get education() { return translate('events.categories.education'); },
  get sports() { return translate('events.categories.sports'); },
  get special() { return translate('events.categories.special'); },
};

export const CATEGORY_ICON: Record<EventCategory, IconName> = {
  concert: 'mic-outline', dj_party: 'disc-outline', music: 'musical-notes-outline', gaming: 'game-controller-outline', social: 'people-outline',
  community_meeting: 'chatbubbles-outline', voice_chat: 'headset-outline', movie_night: 'film-outline', education: 'school-outline', sports: 'football-outline', special: 'sparkles-outline',
};

export const STATUS_LABEL: Record<EventStatus, string> = {
  get draft() { return translate('events.statuses.draft'); },
  get scheduled() { return translate('events.statuses.scheduled'); },
  get preparing() { return translate('events.statuses.preparing'); },
  get live() { return translate('events.statuses.live'); },
  get paused() { return translate('events.statuses.paused'); },
  get ending() { return translate('events.statuses.ending'); },
  get ended() { return translate('events.statuses.ended'); },
  get cancelled() { return translate('events.statuses.cancelled'); },
};

export const ROLE_LABEL: Record<EventRole, string> = {
  get audience() { return translate('events.roles.audience'); },
  get speaker() { return translate('events.roles.speaker'); },
  get dj() { return translate('events.roles.dj'); },
  get moderator() { return translate('events.roles.moderator'); },
  get co_host() { return translate('events.roles.coHost'); },
};

export const TAB_LABEL: Record<EventTab, string> = {
  get upcoming() { return translate('events.tabs.upcoming'); },
  get live() { return translate('events.tabs.live'); },
  get friends() { return translate('events.tabs.friends'); },
  get community() { return translate('events.tabs.community'); },
  get joined() { return translate('events.tabs.joined'); },
  get invited() { return translate('events.tabs.invited'); },
  get created() { return translate('events.tabs.created'); },
  get past() { return translate('events.tabs.past'); },
};

export const ACCESS_LABEL: Record<EventAccess, string> = {
  get public() { return translate('events.access.public'); },
  get friends() { return translate('events.access.friends'); },
  get invite() { return translate('events.access.invite'); },
  get community() { return translate('events.access.community'); },
};

export const JOIN_MODE_LABEL: Record<JoinMode, string> = {
  get open() { return translate('events.joinModes.open'); },
  get request() { return translate('events.joinModes.request'); },
};

export const PARTICIPANT_STATUS_LABEL: Record<ParticipantStatus, string> = {
  get going() { return translate('events.participantStatuses.going'); },
  get invited() { return translate('events.participantStatuses.invited'); },
  get declined() { return translate('events.participantStatuses.declined'); },
  get requested() { return translate('events.participantStatuses.requested'); },
  get waitlisted() { return translate('events.participantStatuses.waitlisted'); },
  get removed() { return translate('events.participantStatuses.removed'); },
  get blocked() { return translate('events.participantStatuses.blocked'); },
  get left() { return translate('events.participantStatuses.left'); },
};

export const PRIMARY_ACTION_LABEL: Record<Exclude<PrimaryAction, 'none'>, string> = {
  get join() { return translate('events.actions.join'); },
  get request() { return translate('events.actions.request'); },
  get joinWaitlist() { return translate('events.actions.joinWaitlist'); },
  get accept() { return translate('events.actions.accept'); },
  get leave() { return translate('events.actions.leave'); },
  get withdraw() { return translate('events.actions.withdraw'); },
  get leaveWaitlist() { return translate('events.actions.leaveWaitlist'); },
  get enter() { return translate('events.actions.enter'); },
  get start() { return translate('events.actions.start'); },
};

export const HOST_ACTION_LABEL: Record<HostAction, string> = {
  get publish() { return translate('events.hostActions.publish'); },
  get prepare() { return translate('events.hostActions.prepare'); },
  get start() { return translate('events.hostActions.start'); },
  get pause() { return translate('events.hostActions.pause'); },
  get resume() { return translate('events.hostActions.resume'); },
  get finish() { return translate('events.hostActions.finish'); },
  get end() { return translate('events.hostActions.end'); },
  get cancel() { return translate('events.hostActions.cancel'); },
};

export const ISSUE_LABEL: Record<DraftIssue, string> = {
  get title() { return translate('events.issues.title'); },
  get description() { return translate('events.issues.description'); },
  get rules() { return translate('events.issues.rules'); },
  get dates() { return translate('events.issues.dates'); },
  get past() { return translate('events.issues.past'); },
  get duration() { return translate('events.issues.duration'); },
  get advance() { return translate('events.issues.advance'); },
  get capacity() { return translate('events.issues.capacity'); },
  get community() { return translate('events.issues.community'); },
  get cover() { return translate('events.issues.cover'); },
  get tags() { return translate('events.issues.tags'); },
  get timezone() { return translate('events.issues.timezone'); },
};

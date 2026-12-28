export default {
  homeScreen: {
    allContentModulesTurnedOff: 'All content modules are turned off. Enable some in Settings.',
    nothingShow: 'Nothing to show',
  },
  moduleGate: {
    moduleUnavailable: 'Module unavailable',
    needsModules: '{{name}} needs these modules first: {{modules}}.',
    notInstalled: 'The {{name}} module is not installed in this build.',
    turnedOff: 'The {{name}} module is turned off. You can enable it in Settings.',
  },
  notFoundScreen: {
    goHome: 'Back to home',
    linkDoesLeadAnywhereSocialHub: 'This link does not lead anywhere in Catpa.',
    pageFound: 'Page not found',
  },
  registry: {
    coreModuleCannotDisabled: '"{{name}}" is a core module and cannot be disabled.',
    dependencyCycle: 'Dependency cycle: {{cycle}}.',
    missingRequiredModuleS: 'Missing required module(s): {{value}}.',
    moduleRegistered: 'Module "{{id}}" is not registered.',
    requiredCoreModuleS: 'Required by core module(s): {{value}}.',
    requiredDisableThoseFirst: 'Required by {{value}}. Disable those first.',
    requiresEnabledFirst: 'Requires {{value}} to be enabled first.',
    requiresWhichRegistered: '"{{id}}" requires "{{dep}}", which is not registered.',
  },
  hero: {
    enter: 'Go in',
    oneFriend: '{{name}} is {{spot}}',
    twoFriends: '{{first}} and {{second}} are {{spot}}',
    manyFriends: '{{name}} and {{count}} of your friends are {{spot}}',
    inside: '{{count}} inside',
    empty: 'Nobody here yet, be the first',
    next: 'Next place',
    inviteFriends: 'Call friends',
    roomName: '{{name}} · {{venue}}',
    somewhere: 'inside',
  },
  header: {
    notifications: 'Notifications',
    notificationsUnread: 'Notifications, {{count}} unread',
  },
  games: {
    invite: '{{name}} invites you to {{game}}',
    sit: 'Sit down',
    title: 'Play together',
  },
  links: {
    all: 'All',
    calendar: 'Calendar',
    write: 'Write',
  },
  events: {
    line_one: '{{day}} {{time}} · {{count}} going',
    line_other: '{{day}} {{time}} · {{count}} going',
  },
} as const;

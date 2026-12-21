export default {
  greeting: {
    goodAfternoon: 'Good afternoon',
    goodEvening: 'Good evening',
    goodMorning: 'Good morning',
    stillUp: 'Still up',
  },
  homeScreen: {
    allContentModulesTurnedOff: 'All content modules are turned off. Enable some in Settings.',
    nothingShow: 'Nothing to show',
    welcome: 'Welcome',
  },
  moduleGate: {
    moduleUnavailable: 'Module unavailable',
    needsModules: '{{name}} needs these modules first: {{modules}}.',
    notInstalled: 'The {{name}} module is not installed in this build.',
    turnedOff: 'The {{name}} module is turned off. You can enable it in Settings.',
  },
  notFoundScreen: {
    goHome: 'Back to home',
    linkDoesLeadAnywhereSocialHub: 'This link does not lead anywhere in SocialHub.',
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
    live: 'Live now',
    demo: 'Demo world',
    enter: 'Enter the world',
  },
  friends: {
    title: 'Friends online',
    all: 'All',
  },
  header: {
    notifications: 'Notifications',
    notificationsUnread: 'Notifications, {{count}} unread',
  },
  games: {
    title: 'Play together',
  },
} as const;

/** The two texts a person accepts at sign-up. Keep them in step with what the app really does. */
export default {
  privacy: {
    title: 'Privacy text',
    intro: 'A plain account of what Catpa keeps and why.',
    account: {
      title: 'Account',
      text: 'Your email address and password are kept so that you can sign in. The password is not stored in readable form.',
    },
    profile: {
      title: 'Profile and look',
      text: 'Your username, name, bio, town, photo and avatar settings; your privacy settings decide who can see them.',
    },
    social: {
      title: 'Friends and posts',
      text: 'Friendships, blocks, posts, comments, likes and your communities and groups are kept so that the app can work.',
    },
    messages: {
      title: 'Messages',
      text: 'Messages and attachments are stored on the server so that the people in the chat can read them. They are not end-to-end encrypted. If a message is reported, moderators can see a copy of it. The location of your phone is read only when you send it to a chat, once; you are not tracked.',
    },
    places: {
      title: 'Places and events',
      text: 'The rooms you enter, your position in them and the events you join are kept. You can hide the place you are in from friends. In a private cinema videos open in YouTube’s own player; Google’s privacy policy applies to it as well.',
    },
    games: {
      title: 'Games and rewards',
      text: 'Game results, rankings, level, coins and items are kept. Some games run on a separate game server, which receives your name in the game and your moves.',
    },
    safety: {
      title: 'Safety',
      text: 'Reports, moderation decisions and account security records are kept to look into abuse.',
    },
    usage: {
      title: 'Usage data',
      text: 'If switched on, which screens are used and how fast the app is are sent with a random install number, never your name or messages. You can switch it off in Settings. If you turn on phone notifications, the notification address of your phone is kept and the short texts travel through Expo, Apple and Google; signing out deletes the address.',
    },
    bugs: {
      title: 'Problem reports',
      text: 'If you press the report button and send, a picture of the screen, your marks, your note and details of your phone and the page (model, battery, kind of connection, speed, the last pages opened) go to the team. You see the picture before sending and can remove it. The picture is deleted after 30 days, the report after 180 days. You can switch the button off in Settings.',
    },
    where: {
      title: 'Where it is kept',
      text: 'Data is kept on Supabase, on servers in Frankfurt. Your data is not sold.',
    },
    deletion: {
      title: 'Deletion',
      text: 'You can delete your account in Settings. Your profile, messages, posts and rewards are removed; reports and moderation records stay without your name, and a record that a deletion happened, with none of your data, is kept for a year.',
    },
    choices: {
      title: 'Your choices',
      text: 'On the privacy screen you choose who sees your profile, who may message or invite you, your online status, whether search finds you and who sees your profile frame.',
    },
  },
  terms: {
    title: 'Terms of use',
    intro: 'The rules for using Catpa. Last updated: 28 December 2026.',
    agreement: {
      title: 'Agreement',
      text: 'By creating an account you accept these terms. If you do not accept them, you can still look around without an account.',
    },
    age: {
      title: 'Age',
      text: 'You must be at least 13 to create an account. If you are under 18, read these terms with a parent or guardian and have their permission.',
    },
    account: {
      title: 'Your account',
      text: 'Your account is yours and cannot be passed on. Do not share your password. Do not pretend to be another person or organisation.',
    },
    conduct: {
      title: 'Conduct',
      text: 'Harassment, threats, hate speech, sexual content, anything that could harm children, fraud, spam and illegal content are forbidden. Do not share other people’s private information without their permission.',
    },
    content: {
      title: 'What you share',
      text: 'The texts, photos and videos you share are yours, and you are responsible for them. You allow us to store them and show them to the people you choose, so that the app can work. Do not upload anything you have no right to share.',
    },
    fairPlay: {
      title: 'Games',
      text: 'Cheating, trying to change game results and abusing the system are forbidden. Results and rewards gained by cheating can be taken back.',
    },
    coins: {
      title: 'Coins and items',
      text: 'Coins, game chips and items are only for use inside the app. They have no real-money value, cannot be exchanged for money and cannot be sold outside the app.',
    },
    weddings: {
      title: 'Weddings',
      text: 'Weddings in the app are symbolic and have no legal effect.',
    },
    safety: {
      title: 'Reports and measures',
      text: 'You can report people and content that break the rules, and block anyone you like. Content that breaks the rules can be removed, and an account can be restricted or closed. You can appeal a decision about your account in the app.',
    },
    service: {
      title: 'The service',
      text: 'Catpa is still being developed. Features can change or be removed, and the service can be interrupted. We cannot promise that it always works without errors. Your rights under the law are not affected.',
    },
    ending: {
      title: 'Leaving',
      text: 'You can delete your account in Settings at any time. The privacy notice says what is deleted.',
    },
    changes: {
      title: 'Changes',
      text: 'These terms can change. The current text is always on this page.',
    },
  },
} as const;

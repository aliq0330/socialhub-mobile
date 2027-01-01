# Store entry: texts and answers, ready to copy (2026-12-29)

Drafts. **Owner:** fill what is marked ⟨…⟩, nobody may invent it. What has to happen in which order: `docs/RELEASE_CHECKLIST.md` B.

## Names and texts
| Field (limit) | Türkçe | English |
| --- | --- | --- |
| Name (30) | Catpa: Oyun ve Arkadaşlar | Catpa: Games and Friends |
| Subtitle, App Store (30) | Buluş, oyna, sohbet et | Meet, play and chat |
| Short description, Play (80) | Avatarınla mekânlarda buluş, arkadaşlarınla oyun oyna, kendi evini kur. | Meet in 3D places with your avatar, play with friends, build your own home. |
| Keywords, App Store (100) | avatar,okey,batak,tavla,satranç,sohbet,arkadaş,kafe,sanal dünya,ev kurma,parti oyunu | avatar,party games,chess,backgammon,chat,friends,virtual world,cafe,home design,multiplayer |

**Uzun açıklama (Türkçe)**
> Catpa, arkadaşlarınla vakit geçirdiğin sanal bir mahalle.
>
> AVATARIN: Yüzünü, saçını ve kıyafetlerini seç.
> MEKÂNLAR: Kafede bir masaya otur, kulüpte dans et, sinemada birlikte film izle, oyun salonunda yarış.
> OYUNLAR: Okey, batak, tavla, satranç, pişti ve 3D parti oyunları. Arkadaşlarınla ya da bilgisayara karşı.
> EVİN: Haritada yerini al, evini kur, döşe ve misafir ağırla.
> SOHBET: Mesajlar, gruplar, topluluklar, anketler.
>
> Jetonlar ve oyun çipleri yalnızca uygulama içindir; gerçek para değeri yoktur, satın alınmaz ve paraya çevrilmez.

**Long description (English)**
> Catpa is a virtual neighbourhood for you and your friends.
>
> YOUR AVATAR: choose the face, the hair and the clothes.
> PLACES: sit down in the café, dance in the club, watch films together, race in the arcade.
> GAMES: Okey, chess, backgammon, card games and 3D party games, with friends or against the computer.
> YOUR HOME: take a plot on the map, build, furnish and have guests.
> CHAT: messages, groups, communities, polls.
>
> Coins and chips are for the app only: they have no real value, cannot be bought and cannot be cashed out.

Category: Social Networking (App Store), Social (Play). Pictures: from a real phone once there is a build (App Store 6.9", at least three; Play at least two, and a 1024 × 500 banner). The icon `assets/icon.png` is 1024 × 1024 without transparency, as Apple asks.

## Addresses
| Field | Value |
| --- | --- |
| Privacy policy | https://aliq0330.github.io/socialhub-mobile/privacy-text (open without an account; add the operator's name and contact address first) |
| Terms | https://aliq0330.github.io/socialhub-mobile/terms |
| Deleting an account without the app (Play) | https://aliq0330.github.io/socialhub-mobile/delete-account (sign in, delete) |
| Support | ⟨an address or page of the owner⟩ |
| Operator, contact | ⟨name⟩, ⟨e-mail⟩ |
| Account for the reviewers | ⟨make one in the app, write its password only into the store's own form⟩ |

The three pages answer with 200 after the next merge (`web.yml` writes them as files of their own; before, they opened with the code 404, which a store refuses).

## Data (Apple "App Privacy", Play "Data safety")
No advertising, no tracking across apps, nothing sold, everything encrypted on the way, people can have it deleted.

| Data | Collected | Linked to the person | Why |
| --- | --- | --- | --- |
| E-mail | yes | yes | account |
| Name, user name, city as typed, photo | yes, the last three optional | yes | profile |
| Messages, photos, videos, voice messages, posts | yes | yes | what the app does |
| Precise location | only when sent into a chat, once | yes | what the app does |
| Friends, groups | yes | yes | what the app does |
| Game results, coins, goods | yes | yes | what the app does |
| Notification address of the phone | if turned on | yes | notifications |
| Use of the app, speed, errors | can be turned off | no | making it better (`docs/ANALYTICS_SPECIFICATION.md`) |
| Picture of the screen, note, model of the phone, battery, connection | only when the person sends a problem report; picture 30 days, report 180 days | yes | making it better (`docs/BUG-REPORTS.md`) |
| Contacts of the phone, health, money, browsing | no | | |

Live voice is passed on, never recorded. Processors: Supabase, Cloudflare, Expo; Apple and Google for notifications; YouTube's player in private cinemas.

## Questions about age and content
- People can write to each other, post pictures and talk: **yes**. Reporting, blocking, muting and a queue for moderators exist.
- Gambling for money: **no**. **Simulated gambling:** the card and board tables take an entry in chips that cannot be bought: answer **yes, infrequent**, say so in the note to the reviewer. This raises the age rating.
- Violence: mild, cartoon-like (Gemideki Hain, Vampir Köylü, Balon Savaşı). No sexual content; the club serves drinks without alcohol.
- Lowest age in our terms: 13. The stores' forms may ask for more because of chips and open chat; take the higher answer. ⟨A lawyer should look at this and at the texts.⟩
- Unrestricted web access: no (only YouTube's player).

## Permissions, reason for the reviewer
Photos: profile picture and chat. Camera: a photo or video for a post or chat. Microphone: voice messages and talking in rooms, always off at first. Location: only when sending it to a chat. Notifications: after the switch in Settings.
Play's form for `READ_MEDIA_IMAGES` / `READ_MEDIA_VIDEO`: the chat's panel shows the newest photos to pick from.

## Building
`eas.json` → `production` carries the public address and the publishable key of the backend, so a store build is never an empty demo.
`npx eas-cli build --profile production --platform ios|android` (needs the accounts), then `npx eas-cli submit --profile production`.
Updates over the air for store builds are a step of their own, on purpose: `npx eas-cli update --branch production --environment preview`. The workflow publishes only to `preview`.

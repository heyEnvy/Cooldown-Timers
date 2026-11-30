# 1v9.lol

**1v9.lol** is a League of Legends companion that sits on top of the game. In champion select it shows Master+ runes, summoner spells and item builds for your pick and imports them into the client in one click. Once the game loads it shows your enemies' cooldowns.

![Screenshot](docs/screenshot.png)

## Champion select: runes and builds

When you lock in or hover a champion, 1v9.lol shows Master+ data from [lolalytics](https://lolalytics.com) for your pick and role, optionally against one enemy:

- **Runes**: the most popular page and the highest win rate page.
- **Summoner spells** and **skill order**.
- **Items**: starting items, boots, and the most picked 1st to 4th items.

**Import** writes the chosen rune page, the spells and an item set into the League client. Pages and item sets it creates start with `1v9`, and it only ever replaces its own, never yours. If there's no free rune page slot, delete one or rename one to start with `1v9`. Nothing in the client changes until you click Import.

**Save as mine** copies the rune page and spells you have in the client now, plus your own item set for that champion, and offers them as a "mine" option next time you play it.

## In game: cooldowns

Once the game loads, the app finds the enemy champions by itself, so there's nothing to type. It has two tabs:

- **Tracker** puts all five enemies on one screen with large icons: both summoner spells, the ultimate, and any basic abilities you pick. Each tile shows the cooldown at the enemy's current level.
- **Sheet** lists every ability per rank, one card per enemy. In **Lane** view your lane opponent is open and the others are collapsed; jungle, or games without assigned lanes, show everyone. Hover an ability to see its range.

Click a Q, W or E in the Sheet to add it to the Tracker or take it off. The choice is saved per champion. By default the Tracker shows escapes and spell shields (Yasuo W, Yone E, Kassadin E...) and any basic ability with a cooldown of 60 seconds or more.

Ranks come from the enemy's level. The ult rank is exact (6 / 11 / 16). The game doesn't report basic ability ranks, so the app assumes points are spread evenly over Q, W and E.

**Timers** are off by default and meant for custom games only. Turn them on and click a tile, summoner spell or ult when you see it used. It shows the game time it comes back, for example `17:53`, and clears itself at that time. Click again to clear it early. There are no alerts or sounds.

## Use in matchmade games

This is an educational project. Riot's rules for third-party apps ban tracking enemy summoner spell and ability cooldowns, including helping players track them with timers. Keep **Timers** off outside custom games. The app can't tell a custom game from a matchmade one, so that's up to you. Without timers it's a reference sheet with the same numbers you'd find on the wiki; Riot's rules don't say whether that's allowed. The app isn't registered with Riot, so use it at your own risk.

## Download

Get `1v9.lol.exe` from the [latest release](https://github.com/heyEnvy/Cooldown-Timers/releases/latest) and double-click it. There's nothing to install. It takes a few seconds to open the first time.

Windows may say "Windows protected your PC", because the exe isn't signed. Click **More info**, then **Run anyway**.

Play League in **Borderless** or **Windowed** mode so the window can stay on top. The window fills in after the loading screen, when the game's local [Live Client Data API](https://developer.riotgames.com/docs/lol#game-client-api) comes up.

## Running it from source

Needs [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npx install-electron   # downloads the Electron app (only needed once)
npm start              # build and open the window
npm start -- --demo    # open with a sample game, no League needed
```

To build a standalone Windows app instead, run `npm run dist`. It creates `dist/1v9.lol.exe`, which runs without installing anything. Windows may show a "Windows protected your PC" warning because the exe isn't code-signed; click **More info**, then **Run anyway**.

## Updating the data

Champion and summoner spell data lives in `data/game-data.json`. Refresh it from the wiki after a patch:

```sh
npm run update-data
```

The script lists any ability whose cooldown isn't a plain number per rank (for example Yasuo Q, which scales with attack speed). Those show as text in the app.

## How it works

- `scripts/update-data.ts` reads the wiki's `Module:ChampionData` and `Module:SpellData` Lua data, then each ability's data template through the MediaWiki API, and turns cooldowns like `{{ap|25 to 17}}` into per-rank numbers.
- `src/main` is the Electron process. It polls `https://127.0.0.1:2999/liveclientdata/allgamedata` every 2 seconds.
- `src/shared/view.ts` works out your team, your lane opponent and each enemy's ult rank.
- `src/renderer` is the React UI.

```sh
npm test           # parser and game-view tests
npm run typecheck
npm run dev        # run with hot reload
```

## Limits

- Cooldowns are base values. Ability haste from items and runes isn't included.
- Basic ability ranks aren't known, so every rank is shown.

## Credits

Runes, spells and builds come from [lolalytics](https://lolalytics.com). Game data and icons come from the [League of Legends Wiki](https://wiki.leagueoflegends.com) and are available under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). `data/game-data.json` is derived from it and shared under the same license.

1v9.lol isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## License

The code is under the [MIT License](LICENSE). The wiki data in `data/game-data.json` stays under CC BY-SA 3.0, as noted above.

# Envy Custom Client

A small window that sits on top of League of Legends and shows your enemies' cooldowns: summoner spells, ultimates, and every basic ability per rank. It finds the enemy champions on its own once the game loads, so there's nothing to type.

![Screenshot](docs/screenshot.png)

- **Lane view.** If you're mid, top or bot, your lane opponent is open and the rest are collapsed (click one to open it). Jungle, or games without assigned lanes, show everyone. Switch to **All** any time.
- **Ultimate rank.** The ult's likely rank is highlighted from the enemy's level (6 / 11 / 16).
- **Key abilities.** Escapes and spell shields (Yasuo W, Yone E, Kassadin E...) are marked by default. Click any Q/W/E to mark or unmark it, and the choice is saved per champion.
- **Ranges.** Hover an ability to see its range.
- **Timers (off by default, custom games only).** Turn on **Timers** and click an enemy's summoner spell or ult when you see it used. It shows the game time it's back up, for example `up 18:02`. Click again to clear it. There are no alerts or sounds.

## Use in matchmade games

This is an educational project. Riot's rules for third-party apps ban tracking enemy summoner spell and ability cooldowns, including helping players track them with timers. Keep **Timers** off outside custom games. The app can't tell a custom game from a matchmade one, so that's up to you. Without timers it's a reference sheet with the same numbers you'd find on the wiki; Riot's rules don't say whether that's allowed. The app isn't registered with Riot, so use it at your own risk.

## Running it

Needs [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npx install-electron   # downloads the Electron app (only needed once)
npm start              # build and open the window
npm start -- --demo    # open with a sample game, no League needed
```

To build a standalone Windows app instead, run `npm run dist`. It creates `dist/EnvyCustomClient.exe`, which runs without installing anything. Windows may show a "Windows protected your PC" warning because the exe isn't code-signed; click **More info**, then **Run anyway**.

Play League in **Borderless** or **Windowed** mode so the window can stay on top. The sheet fills in after the loading screen, when the game's local [Live Client Data API](https://developer.riotgames.com/docs/lol#game-client-api) comes up.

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

Game data and icons come from the [League of Legends Wiki](https://wiki.leagueoflegends.com) and are available under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). `data/game-data.json` is derived from it and shared under the same license.

Envy Custom Client isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## License

The code is under the [MIT License](LICENSE). The wiki data in `data/game-data.json` stays under CC BY-SA 3.0, as noted above.

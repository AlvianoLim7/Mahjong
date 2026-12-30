# Tile Tally

Photograph the winning mahjong hand, get the Hong Kong points, and keep score with friends.

- The leader starts a room and scores each hand on their phone, then taps Share result to send the totals to WhatsApp.
- After each win you see which patterns earned fan, why, and who pays whom.
- Every game night is kept, with a "settle up" list and all-time totals.

Setup has three parts. The site works after part 1. Part 2 adds live sharing, part 3 adds photo reading.

## 1. Put it on GitHub

1. On github.com, create a new **public** repository, for example `mahjong`.
2. Choose **uploading an existing file**. Drag in everything *inside* this folder, including the `js` and `fonts` folders. Commit.
3. Open **Settings > Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**.
4. After a minute or two the site is at `https://YOUR-NAME.github.io/mahjong/`.

Double-clicking `index.html` on your computer will not work. Browsers block this kind of page when it isn't on a web address.

## 2. Optional: let friends see scores live (free Firebase database)

Skip this if the leader's phone is enough. Always use the same browser, not private mode, and don't clear its data: that deletes the scores.
The Join and Invite buttons only appear once this part is done.

GitHub Pages can only show files, it can't store scores. Firebase does that part. The free Spark plan needs no payment card.
Google sometimes moves these menus, so look for the names in bold.

1. Go to https://console.firebase.google.com and **create a project**. You can say no to Analytics.
2. Open **Realtime Database** (not Firestore) and **create a database**. Pick Singapore and **locked mode**.
3. In its **Rules** tab, delete what is there, paste all of `database.rules.json`, and **Publish**.
4. Open **Authentication**, get started, and turn on **Anonymous** under sign-in methods.
5. Open **Project settings**, scroll to **Your apps**, choose the web icon `</>`, and register an app. You don't need Hosting.
6. Copy the `firebaseConfig` it shows into `config.js`, so the line starts with `export const firebaseConfig = {`. Check that `databaseURL` is in there. If it isn't, copy the address shown at the top of the Realtime Database page.
7. Commit `config.js` to GitHub.

The Firebase settings are safe to publish. The database rules are what protect the scores, so don't skip step 3.

Rooms made before this step stay on the phone that made them.

## 3. Turn on photo reading (leader only)

1. Get a key: a Google one from https://aistudio.google.com/apikey, or a Claude API key from the Claude Console.
2. On the leader's phone, open **Score a win > Photo key** and paste it.

**Never put this key in a file on GitHub.** Strangers scan public code for keys and spend your money. Typed into the site, it stays in that phone's browser and is only sent to the company it belongs to.

Google has a free allowance with daily limits, and says it may use free-tier photos to improve its products. Set a spending limit if you add a payment card.
Without a key, tap the tiles in by hand.

## Good to know

- Leader access is tied to the browser that made the room. Save the backup link from **Invite > Lead from another phone**.
- Anyone who has the room code can see names and scores.
- Photos are not saved in the room.

## Rules it uses

Hong Kong fan, with these defaults: at least 3 fan to win, at most 10, "half spicy" points, and only the discarder pays. All can be changed in **House rules**.

| Win | Who pays |
|---|---|
| Off a discard | Discarder pays the full value (or half, with the other two paying a quarter each) |
| Self-drawn | Each of the other three pays half the value |

The dealer stays after winning or when nobody wins. Otherwise the deal moves on, and the round wind changes after all four have dealt.
Groups differ on these numbers, so agree on them before you play. Fan values follow https://en.wikipedia.org/wiki/Hong_Kong_mahjong_scoring_rules and live in `js/scoring.js`.

## Play online (the `play` folder)

A full Hong Kong mahjong game for up to four friends at `https://YOUR-NAME.github.io/REPOSITORY/play/`. No setup needed.

- Tiles are dealt unsorted. Everyone gets time to arrange them by dragging, then taps **I'm ready**. Drag a tile onto the table to discard it.
- Tips suggest a move and say why. Change the music, effects and voice volume in **Menu**.
- The bulb button shows hands you could aim for, with the tiles you still need. The smiley button sends reactions or throws things at a player.
- Between rounds, the next one starts when everyone is ready, or 15 seconds after the first person is.
- Every round ends with an explanation of the points, and the game ends with a ranking and a round-by-round table.
- Off a discard, only the discarder pays. On a self-draw, each of the other three pays half the table value.
- One person opens a table and sends the link. Bots fill the empty seats, and there is a practice mode against bots only.
- **The host's phone runs the game.** Keep that page open and the screen on. If it closes, everyone waits until the host opens the page again in the same browser, and then the game continues.
- If a friend loses connection, a bot plays for them until they return.
- Messages go through free public relays (listed in `play/relays.js`) that nobody guarantees. All are used at once, so one can fail. They are encrypted: relays and other players cannot read your tiles.
- The host's phone holds every hand, so a technical host could peek. Pick a host you trust.

## For developers

No build step, but run `node tools/version.mjs` before publishing so browsers load all the new files together. `play/three.js` is a bundled copy of three.js (MIT) for the 3D table. Run locally with `python3 -m http.server`, and test the scoring with `node --test tests/*.test.js`.
`js/firebase.js` is a bundled copy of the Firebase web SDK 13.5.1 (Apache 2.0). Fonts: Sofia Sans and Noto Serif TC and Yuji Boku (SIL Open Font License).

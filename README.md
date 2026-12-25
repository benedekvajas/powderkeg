# Powderkeg

A snowboarding game that runs in the browser. One huge mountain and a neon city at night, tricks that light the Fuse, races against five rivals, five game modes, and an item race for up to six friends.

**The Keg Run** is the main mode, alone or with friends: three races, six riders, five abilities. Tricks fill the Fuse. A full Fuse is one boost: all of it burns in one huge push. An ability costs one or two of its three parts and then needs a moment before you can use it again.

**Halogen** is one long race through a neon city, from the highest roof down to the sea, with the same rules. Everybody is dealt one ability and picks a second one before the start. First over the line wins.

After an update, press Ctrl+F5 once. Players with different versions cannot meet in a room.

The city is built by the C++ program in `cityCode.js` (compiled to WebAssembly) when you first go there.

Works best in a current Chrome, Edge or Firefox with a graphics card. Keyboard, or a PlayStation or Xbox controller.

## Put it online with GitHub Pages

1. Put the files of this folder in the top level of the repository, on the `main` branch.
2. In the repository, open **Settings**, then **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and press **Save**.
4. After a minute or two the address of the game appears on that same page.

## Full screen on a phone

The game is played with a controller connected over Bluetooth; there are no touch controls.

- **iPhone and iPad:** open the address in Safari, tap **Share**, then **Add to Home Screen**. Started from that icon, the game fills the whole screen. Safari itself cannot do that for games on an iPhone.
- **Android:** open the address in Chrome, then **Add to Home screen** from its menu.

## Try it on your own computer

There is nothing to build. Run `python -m http.server` in this folder and open `http://localhost:8000`.

## Racing friends

Choose **Item race**, then **Race friends**, and send the invitation link or the room code. Nobody needs an account.

- Browsers connect directly to each other. Free public servers (Nostr relays) only introduce the players, and see neither names nor the race.
- Players in the same room can see each other's internet address, as in any direct connection.
- Some networks block direct connections. Then a free public message server (`broker.emqx.io`) passes everything on, encrypted with a key made from the room code. That adds about 0.2 seconds of delay. It is a test server without guarantees; `relay.js` is the place to put another one.

## Saves

Progress is kept in the browser. It is not shared between browsers or computers.

## Licences of what is included

| Part | Licence |
|---|---|
| [three.js](https://threejs.org) | MIT, `licenses/three.js.txt` |
| [Trystero](https://github.com/dmotz/trystero) | MIT, `licenses/trystero.txt` |
| [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) | MIT, `licenses/noble-secp256k1.txt` |
| Dela Gothic One | SIL Open Font License, `licenses/dela-gothic-one.txt` |
| Barlow Semi Condensed | SIL Open Font License, `licenses/barlow-semi-condensed.txt` |

All models, tracks, music and sounds were made for this game.

# RetroPrism Launcher

**Play your original disc on modern Linux.** Choose your disc image and the
launcher checks it, prepares the game on your computer and starts it with
[RetroPrism](https://github.com/OpenTrek/retroprism)'s high-definition
renderer. No account, no store, no Wine.

**[Download the latest preview](https://github.com/OpenTrek/retroprism-launcher/releases)**
· [What you need](#what-you-need) · [First steps](#first-steps) · [Known limits](#known-limits) · [Legal](#legal)

![The library with Dominion Wars ready to play](docs/library.webp)

> [!IMPORTANT]
> **The game is not included.** You need your own copy of the original disc.
> This is an unofficial preview, not affiliated with the owners of Star Trek or
> of the game.

## What you need

| | |
| --- | --- |
| **Game** | *Star Trek: Deep Space Nine – Dominion Wars*, **USA release 1.01**, as a `.bin` image of your own disc |
| **System** | 64-bit Linux on a PC (x86-64) with glibc 2.35 or later: Ubuntu 22.04, Linux Mint 21, Debian 12, Fedora 36 or newer |
| **Graphics** | A working driver with **OpenGL 3.3**. The game window is 1920 × 1080 |
| **Desktop** | X11, or Wayland with XWayland |
| **Disk** | About 500 MB for the launcher and the game, plus about 1.7 GB if you turn on every HD effect |

Python, compilers and 32-bit libraries are **not** needed: the AppImage carries
what it uses. Preparing and playing work without an internet connection. Only the
[catalog](#adding-games) uses one, when you ask.

We tested this preview on Linux Mint 22.3 with an NVIDIA GTX 1070, and on a
clean Ubuntu 24.04 with software rendering. Other systems in the table should
work but have not been tried.

### The disc image

Only the USA 1.01 release works. The image has to be a **raw copy of the data
track, with 2352 bytes per sector**. That is the `.bin` of a BIN/CUE pair. An
`.iso` keeps only part of each sector, so it will be refused.

| | |
| --- | --- |
| Size | 647,126,928 bytes |
| SHA-256 | `d565feb5178dd96cc7f519f0df9283c56f62e7b51f8cb882ce678519ee8efccf` |

To check yours before installing: `sha256sum "Dominion Wars.bin"`. The launcher
runs the same check and changes nothing in your image.

## First steps

1. Download `RetroPrism-0.2.0-linux-x86_64.AppImage` from
   [Releases](https://github.com/OpenTrek/retroprism-launcher/releases).
2. Allow it to run: right-click → **Properties → Permissions → Allow executing
   as a program**, or in a terminal:
   ```bash
   chmod +x RetroPrism-0.2.0-linux-x86_64.AppImage
   ./RetroPrism-0.2.0-linux-x86_64.AppImage
   ```
3. Select **Install from your disc** and choose your `.bin`.
4. When the check finishes, select **Play**.

![Checking the disc image](docs/preparing.webp)

Your game and your saves go to `~/RetroPrism`. You can choose another folder in
**Settings**: a folder that already has files gets a `RetroPrism` folder inside.
The launcher follows your system's language, in English or Latin
American Spanish, and you can change that there too.

Closing the window leaves the launcher in the system tray. Use **Quit** in the
tray menu to close it completely.

## Playing

![Dominion Wars running with the HD renderer](docs/gameplay.webp)

| Key | In the game |
| --- | --- |
| <kbd>Esc</kbd> | Menu, with **Save Game** and **Load Game** |
| <kbd>F1</kbd> | Graphics options |
| <kbd>F2</kbd> / <kbd>F3</kbd> | Full telemetry / FPS counter |
| <kbd>F4</kbd> | Mission panel, only in a development session |
| <kbd>F12</kbd> | Quit |

Each game has its own page, with these options:

- **Everything in HD** turns on every effect and the most detailed hulls. It
  builds textures from your own disc, about 1.7 GB, which takes several minutes the
  first time. You can cancel and play at once: missing textures use the originals.
  **Build HD** on the game's page finishes the job later.
- **OpenGL 3.3** helps with older graphics drivers.
- **Development session** opens any campaign mission with F4. Its saves are kept
  apart from yours.

![The Dominion Wars page with its disc and options](docs/game.webp)

![Language, folder and appearance settings](docs/settings.webp)

## Adding games

Dominion Wars comes with the launcher. **Catalog** shows the other games RetroPrism
can run: press **Look for games**, then **Add** on the one you own. The launcher
downloads what that game needs, checks it and puts it in your library. No game
is included in a download either: you still need your own disc.

![The catalog, with Dominion Wars already in the library](docs/catalog.webp)

The catalog remembers what it last saw, so it opens without a connection. When a
game has a newer version, **Update** brings it without a new launcher.
**Remove** takes a game you added out of the library and keeps your saves.

## Known limits

- This is a preview. The first mission has been tested. The full campaign has not.
- Multiplayer and video playback are not available.
- Dominion Wars is the only game ready for the catalog so far. *Star Trek: Legacy* is
  experimental and still has to be built from [its source](https://github.com/OpenTrek/retroprism-games).
- On Windows the launcher can be built, but it cannot run a game yet.
- Nothing updates by itself. Games update from the catalog. To update the launcher,
  download the new AppImage. Your games and saves stay where they are.

### If something goes wrong

| What you see | What to try |
| --- | --- |
| That image is not the edition this game supports | Compare the size and SHA-256 above. An `.iso` or another region will not work |
| Nothing opens | Start it from a terminal to read the message. If it mentions FUSE, add `--appimage-extract-and-run` |
| The game closes or stays black | Turn on **OpenGL 3.3** on the game's page and update your graphics driver |
| Something else | [Open an issue](https://github.com/OpenTrek/retroprism-launcher/issues) with your distribution, graphics card and the message. Never attach game files |

To remove everything, delete the AppImage, `~/RetroPrism` and the folders
`~/.config/retroprism-desktop` and `~/.config/retroprism`. Your saves are inside `~/RetroPrism`, so copy
them first if you want to keep them.

## Legal

**No affiliation.** RetroPrism and this launcher are an unofficial,
non-commercial fan project. They are not made, sponsored, endorsed or approved
by CBS Studios, Paramount, Simon & Schuster, Gizmo Games or any other owner of
rights in Star Trek or in the games.

**Trademarks.** *Star Trek*, *Deep Space Nine*, *Dominion Wars* and related names
and marks belong to their respective owners. They are used here only to identify
the games this software works with.

**No game content.** The download contains no game executable, artwork, sound,
video or data from the disc, and no link to obtain them. Everything the game
needs is read from the image you supply and stays on your computer. Please do not
ask for, share or attach game files in this project.

**Your copy.** Use an image made from a disc you own. The rules on copying your
own discs differ between countries, and following yours is your responsibility.

**Game art.** The Dominion Wars cover and background in the launcher are an
unofficial, AI-generated recreation of the original 2001 cover. The original
design belongs to its owners, and no licence in this repository covers these
images. The gameplay picture above shows the original game running.

**Software licences.** The launcher's code is under the
[GNU General Public License, version 3 or later](LICENSE), and so is
[RetroPrism](https://github.com/OpenTrek/retroprism), the separate program inside
the AppImage that runs the games. The AppImage also contains SDL, FFmpeg, Python, cairo, OpenSSL, the
GNU C Library, Electron and other software under their own licences. Their texts
are inside the AppImage, in `resources/resources/runtime/licenses`, in the `licenses`
folder of each game and beside the launcher's executable. RetroPrism's
[package recipe](https://github.com/OpenTrek/retroprism/tree/main/runtime/package)
names the version and source of each bundled component. The Space Grotesk and
Space Mono fonts are under the SIL Open Font License.

**Privacy.** There are no accounts, telemetry or advertising, and the launcher sends
nothing about you or your discs. It connects only when you check the catalog or add a
game. Those downloads come from GitHub, which sees your IP address and which files
were asked for, as with any download.

**No warranty.** The software is provided as is, without warranty of any kind, to
the extent the law allows. Keep copies of saves you care about.

**Rights holders.** If you own rights in something here and have a concern,
please [open an issue](https://github.com/OpenTrek/retroprism-launcher/issues)
so we can address it.

This section describes the project. It is not legal advice.

## For developers

### Running it from source

You need Node 22, pnpm 10, a C++17 compiler and CMake, plus a checkout of
RetroPrism beside this one and another of
[retroprism-games](https://github.com/OpenTrek/retroprism-games) beside that.

```bash
pnpm install
pnpm --filter @retroprism/launcher-core build
pnpm --filter retroprism-desktop build
RETROPRISM_RUNTIME=/path/to/retroprism pnpm --filter retroprism-desktop dev
```

`RETROPRISM_RUNTIME` points at the RetroPrism checkout or at a prepared runtime
package. Without it the launcher opens and says what is missing.

| Variable | What it changes |
| --- | --- |
| `RETROPRISM_RUNTIME` | Where the game profiles and their binaries live |
| `RETROPRISM_HOME` | Where prepared games are kept, unless you choose a folder in the launcher |
| `RETROPRISM_GAMES` | More folders with games, separated by `:` |
| `RETROPRISM_INDEX` | Another catalog, for tests |
| `RETROPRISM_DATA_DIR` | Where the launcher keeps its own settings |

### Building the AppImage

The AppImage carries a prepared RetroPrism runtime, so whoever opens it needs no
compiler, Python or 32-bit libraries: only their own disc image and a desktop
with OpenGL 3.3 and glibc 2.35 or later (Ubuntu 22.04, Debian 12 and newer). The
games inside it are the packages given to `build.sh`.

```bash
# Both need podman or docker.
/path/to/retroprism-games/package.sh /tmp/games dominion-wars
/path/to/retroprism/runtime/package/build.sh /tmp/package /tmp/games/*.tar.xz
cd apps/retroprism
RETROPRISM_PACKAGE=/tmp/package/runtime pnpm package:linux
```

### What is in here

| Package | What it holds |
| --- | --- |
| [packages/core](packages/core) | The whole interface, the window, the bridge and the native game supervisor, shared with other launchers |
| [apps/retroprism](apps/retroprism) | What RetroPrism adds: games from the runtime, the disc picker, preparation and options |

The interface exists once. A launcher passes `LauncherApp` a configuration with
its name, its bridge and the wording it changes, and can add pages, a sign-in
gate, tools and details for each game. The core knows nothing about accounts,
discs or servers. Covers, titles and every other text about a game come from its profile, so
a new game needs no launcher release.

The launcher talks to RetroPrism through one command, `runtime/cli.py`, which
answers with JSON. It never reaches inside a game's installation, and a game
profile keeps its own logic. The contract is described in RetroPrism's
[architecture notes](https://github.com/OpenTrek/retroprism/blob/main/docs/architecture.md).

### Checks

```bash
pnpm -r test            # unit tests for both packages
pnpm leaks              # refuse anything that belongs to a private product
pnpm --filter retroprism-desktop test:app   # start the real launcher and read its library
pnpm --filter retroprism-desktop test:catalog   # add, update and remove a game, from this computer
```

`pnpm leaks` is part of publishing. Some of this code grew up in a closed
project, and nothing from that project should arrive with it. Naming what must
not appear would itself give it away, so the list is kept outside the
repository, in `tools/leak-patterns.local.json` or wherever
`RETROPRISM_LEAK_PATTERNS` points. Run `pnpm leaks:strict` before pushing: it
refuses to run without that list.

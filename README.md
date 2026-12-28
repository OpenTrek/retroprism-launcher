# RetroPrism Launcher

**Point at your own disc image and play.** A desktop launcher for the games
[RetroPrism](https://github.com/OpenTrek/retroprism) brings to Linux: it finds
what each game needs, prepares it from the disc you own, and starts it.

No account, no store, no sign-in. The launcher never carries game content: the
files come from your disc and stay on your machine.

![The library with Dominion Wars prepared and its options](docs/library.webp)

## Running it from source

You need Node 22, pnpm 10, a C++17 compiler and CMake, plus a checkout of
RetroPrism beside this one.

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
| `RETROPRISM_DATA_DIR` | Where the launcher keeps its own settings |

## Building the AppImage

The AppImage carries a prepared RetroPrism runtime, so whoever opens it needs no
compiler, Python or 32-bit libraries: only their own disc image and a desktop
with OpenGL 3.3 and glibc 2.35 or later (Ubuntu 22.04, Debian 12 and newer). It
includes Dominion Wars.

```bash
/path/to/retroprism/runtime/package/build.sh /tmp/package   # needs podman or docker
cd apps/retroprism
RETROPRISM_PACKAGE=/tmp/package/runtime pnpm package:linux
```

## What is in here

| Package | What it holds |
| --- | --- |
| [packages/core](packages/core) | The whole interface, the window, the bridge and the native game supervisor, shared with other launchers |
| [apps/retroprism](apps/retroprism) | What RetroPrism adds: games from the runtime, the disc picker, preparation and options |

The interface exists once. A launcher passes `LauncherApp` a configuration with
its name, its bridge and the wording it changes, and can add pages, a sign-in
gate, tools and details for each game. The core knows nothing about accounts,
discs or servers. Covers and titles come from each game's profile, so a new game
needs no launcher release.

The launcher talks to RetroPrism through one command, `runtime/cli.py`, which
answers with JSON. It never reaches inside a game's installation, and a game
profile keeps its own logic. The contract is described in RetroPrism's
[architecture notes](https://github.com/OpenTrek/retroprism/blob/main/docs/architecture.md).

## Checks

```bash
pnpm -r test            # unit tests for both packages
pnpm leaks              # refuse anything that belongs to a private product
pnpm --filter retroprism-desktop test:app   # start the real launcher and read its library
```

`pnpm leaks` is part of publishing. Some of this code grew up in a closed
project, and nothing from that project should arrive with it. Naming what must
not appear would itself give it away, so the list is kept outside the
repository, in `tools/leak-patterns.local.json` or wherever
`RETROPRISM_LEAK_PATTERNS` points. Run `pnpm leaks:strict` before pushing: it
refuses to run without that list.

## Licence

GNU General Public Licence, version 3 or later. See [LICENSE](LICENSE).

The licence covers the code. The game art in the screenshot above is an unofficial,
AI-generated recreation of the original Dominion Wars cover. The design, names
and trademarks belong to their respective owners, and this licence does not
cover them.

The bundled fonts, Space Grotesk and Space Mono, carry their own SIL Open Font
Licence, included beside them in
[packages/core/assets/fonts](packages/core/assets/fonts).

## Status

Early. Dominion Wars can be prepared and played on Linux. On Windows the
launcher opens but cannot run a game yet. Downloadable game servers are planned.

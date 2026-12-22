# Dungeonbound Desktop

A Windows desktop wrapper and development project for the Dungeonbound pixel-art roguelike.

## Requirements

- Windows 10/11 (64-bit)
- Node.js 20 LTS or newer
- npm (included with Node.js)

## Run in development

1. Install Node.js from https://nodejs.org/
2. Extract this project folder.
3. Open PowerShell in the extracted `Dungeonbound-Desktop` folder.
4. Run:

   ```powershell
   npm install
   npm start
   ```

## Build Windows installers

Run on Windows:

```powershell
npm install
npm run dist
```

The output appears in `release/`:
- `Dungeonbound-0.1.0-x64.exe` — NSIS installer
- `Dungeonbound-0.1.0-Portable.exe` — portable executable

To build only the installer:

```powershell
npm run pack:installer
```

## Save-game location

Saves are stored in Electron's per-user application data directory, not inside the installation folder. On Windows this is normally:

`%APPDATA%\dungeonbound\savegame.json`

Uninstalling or replacing the game does not normally remove this user data directory. Back up this file before major development builds.

## Updating the game

Keep this source project as the canonical development copy. For each update:

1. Make changes in `src/`.
2. Increment `version` in `package.json`.
3. Build again with `npm run dist`.
4. Install the new version over the old one.

The save format has a `schemaVersion` field. When changing save data in a future release, add a migration in `src/main.js` before loading old saves. Do not change the save schema casually.

## Project structure

```text
Dungeonbound-Desktop/
  package.json       Build scripts and Electron Builder configuration
  src/
    main.js          Desktop window and safe save-file IPC
    preload.js       Narrow, context-isolated API
    index.html       Game interface
    style.css        Pixel roguelike interface styling
    game.js          Game rules, procedural generation, rendering and controls
```

## Important prototype notes

This is a desktop-ready starter project, not a finished commercial release. The current game includes procedural room generation, movement, basic enemy behavior, combat, classes, equipment, loot, bosses, and local save/load plumbing.

The initial save implementation stores character progression and inventory. The current floor map and enemy positions are regenerated when a save is resumed; a later save-system milestone should serialize the exact map, visibility, enemy positions, and floor loot to provide exact mid-floor restoration.

No Windows `.exe` is compiled in this environment. Build the installer on a Windows PC using the commands above.

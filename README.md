# Scripture Explorer

Scripture Explorer is a Tauri 2 and React desktop Bible reader for macOS and Windows. It uses Lighthouse Media Center’s Bible catalog, SQLite format, reference aliases, and fuzzy verse search.

## Run or build

Install a current Node.js LTS, the stable Rust toolchain, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. On macOS, install the Xcode command line tools. On Windows, use the MSVC Rust toolchain, the Visual Studio C++ build tools, and WebView2.

```sh
npm ci
npm run tauri dev
npm run tauri build
```

Build on the target operating system. Tauri writes the macOS app and disk image or the Windows NSIS installer under `src-tauri/target/release/bundle/`.

### VS Code

Open the project folder in VS Code and run `npm ci` once after installing the prerequisites.

- **Run the desktop app** using **Terminal → Run Task… → Scripture Explorer: Run**.
- **Debug Rust** by installing the recommended CodeLLDB extension, selecting **Debug Scripture Explorer (Rust)** in **Run and Debug**, and pressing **F5**. The launch builds the debug binary and starts Vite.
- **Build a release** using **Terminal → Run Build Task…**. This runs the default **Scripture Explorer: Build Release** task.

Run and Debug both use port 1421. When switching between them, use **Terminal → Terminate Task…** to stop the active **Run** or **Start Vite** task.

## Read, search, and take notes

- Open **Translations** to download an edition, enable installed translations in the reader, or set a default. Refresh the list after changes in Lighthouse.
- Choose a book and chapter in **Reader**. Search by **Reference**, including ranges such as `John 3:16–18`, or switch to **Verse text** to search words and phrases with accent and typo tolerance. Reference names and aliases depend on the selected translation.
- Press **⌘B** on macOS or **Ctrl+B** on Windows to focus the reader search. In the search field, type `@` to start a fresh reference search or `/` to start a fresh verse-text search.
- Create a titled note in **Notes** and add text or passages. In the reader, click one verse and Shift-click another in the same chapter to select the full range. You can also extend the range with Shift+↑ or Shift+↓. Choose **Add to note** to save it as one reference. Drag the handles or use the arrow buttons to reorder notes and entries. Clicking a saved reference opens its passage in the original translation.
- Use the language selector to switch between English and Hungarian. The app remembers your choice.

Both desktop applications discover downloaded databases in `~/.verse-database` on macOS and `%USERPROFILE%\.verse-database` on Windows. The same SQLite files can be read offline by both. Scripture Explorer also reads compatible Lighthouse imports from the shared `imported` subfolder. It stores notes and translation preferences in its own Tauri app data directory.

## Checks

```sh
npm run build
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

To test a real catalog download into a temporary directory, run `cargo test --manifest-path src-tauri/Cargo.toml downloads_the_published_catalog -- --ignored` with internet access.

## Continuous integration and releases

Pushes to `main` and pull requests build the desktop app and run the frontend and Rust tests on Windows and macOS. Windows also installs the generated setup executable and checks that the app opens. A separate weekly workflow, **Live Bible download check**, runs the real catalog download test.

To publish a release, choose **Run workflow** under **Actions → Publish desktop release**. Select the branch and the version bump (**patch**, **minor**, or **major**). The workflow increments the higher of the latest stable version tag and the version in `src-tauri/tauri.conf.json`. After the builds and tests pass, it tags the selected commit and publishes the Windows x64 installer and a notarized macOS disk image for Intel and Apple silicon. The Windows installer is not code-signed.

Pushing a stable version tag that matches the version in `src-tauri/tauri.conf.json` also starts the workflow.

Releases need the `APPLE_TEAM_ID` repository Actions variable and these repository Actions secrets for macOS signing. The release stops early if any are missing.

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | Base64-encoded password-protected `.p12` export of the Developer ID Application certificate and private key |
| `APPLE_CERTIFICATE_PASSWORD` | Password for the `.p12` export |
| `APPLE_ID` | Apple Account email for the developer team |
| `APPLE_PASSWORD` | App-specific password for that Apple Account |

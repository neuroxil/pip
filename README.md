<p align="center">
  <img src="ui/pip.png" width="96" height="96" alt="Pip, an orange desktop cat">
</p>

<h1 align="center">Pip 🐾</h1>

<p align="center"><strong>A desktop cat for Windows with 74 offline tools and optional AI chat.</strong></p>

<p align="center">Version 1.0.4 · Windows x64 · Electron + TypeScript</p>

## Meet Pip

Pip is a little cat that sits on your desktop. Drag it to your favorite corner, pet it, or right-click to give it a treat. Click the cat to open a compact panel for setting timers, planning your day, taking notes, and chatting.

Pip starts in **No AI** mode. All 74 tools and the cat’s care actions work without an account or internet connection. If you want AI chat, you can connect an eligible ChatGPT account, use an API key, or choose a local AI server or installed agent.

## Features

| | What you can do |
| --- | --- |
| 🐈 **Care for your cat** | Pet, play, wave, stretch, groom, give food and treats, or put your cat down for a nap. Watch it grab treats with both paws and chew. Hunger and illness persist across restarts, and a sick cat can receive virtual medicine. |
| 📅 **Plan your day** | Schedule events and one-time, daily, or weekly reminders. Check today’s agenda and look up recent alerts. Pip surfaces alerts that came due while it was closed or the PC was asleep. |
| ⏱️ **Keep time** | Start named countdowns, run Pomodoro sessions, take timed breaks, or use a stopwatch with laps. |
| 🗒️ **Get things done offline** | Keep a checklist, search your notes, calculate and convert values, clean up text, check world times, find files by name, and pin app and folder shortcuts. |
| 💬 **Pick up a conversation** | Search titles and message text, skim previews, start a new chat, and rename or export saved conversations. AI uses the cat name you choose in Settings. |
| 🎨 **Make Pip yours** | Pick from six themes and nine cat looks, save an accent for each theme, rename your cat, and configure automatic naps, reduced motion, and always-on-top. |

**Jump to** · [🔨 Build from source](#build-and-install-from-source) · [🐾 First steps](#use-the-desktop-cat) · [🔌 Connect AI](#connect-ai) · [📚 All 74 tools](#offline-tool-reference) · [🛠️ Troubleshooting](#troubleshooting) · [📝 Changelog](CHANGELOG.md)

## Build and install from source

**You’ll need** 64-bit Windows, Node.js 24, and npm on your PATH. Building the installer also requires Windows PowerShell and the 64-bit .NET Framework 4.x C# compiler at `%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`. The first dependency install and Electron runtime download require internet access.

1. Clone the GitHub repository or extract its source ZIP. Open PowerShell in the folder containing `package.json`.
2. Install the pinned dependencies. Run the tests, then start the app.

   ```powershell
   npm ci
   npm test
   npm start
   ```

3. To build the per-user installer, run the packaging command in the same project folder.

   ```powershell
   npm run package
   ```

   This compiles TypeScript, packages Electron, and creates the unsigned installer at `release\Pip-Setup-1.0.4-x64.exe`. The installer uses the version from `package.json`. The unpacked build lives in `release\win-unpacked\`. To run it without installing, keep that folder intact and open its `Pip.exe`. To install, run the setup executable and open **Pip** from Windows Start.

`npm test` compiles the app and runs automated tests with simulated cloud services and CLI agents. `npm run test:windows` runs the desktop smoke test with a disposable local profile. `npm run build` compiles TypeScript without launching Pip. `node scripts/icon.cjs` regenerates the icons from source.

### Put the source on GitHub

Extract the GitHub upload ZIP. Upload its contents to your repository root so `README.md` and `package.json` sit at the top level. Include the hidden `.github` folder, `.gitignore`, and `.gitattributes`. The GitHub Actions workflow runs `npm test` on Windows. Keep dependencies, installers, local app data, and credentials out of the repository. The included OpenAI runtime has its own license and notices. [Bundled runtime license and notices](src/vendor/siwc/README.md)

## Use the desktop cat

1. 🐾 **Open Pip.** Launch it from Windows Start after installing, or run `npm start` from the source folder. Click the cat to open the panel.
2. ⏱️ **Try an offline action.** Keep **No AI** selected and enter `/timer 10m` in **Chat**. Open **Tools → Up next** to see it. You can also open **Tools**, search for an action, and fill in its form.
3. 🐱 **Give the cat a treat.** Right-click the desktop cat and choose **Give a treat**. Use the same menu for food, play, and virtual medicine when the cat is sick.
4. 🎨 **Personalize it.** Under **Settings → Companion**, change the cat’s name and select **Save preferences**. Under **Settings → Appearance**, choose a theme, accent, and breed, then select **Save appearance**.
5. 💬 **Try AI chat when you’re ready.** Follow the [connection guide](#connect-ai). Once a connection is active, select **Chats** or press **Ctrl+K** to find past conversations or choose **New chat**.

| Control | What it does |
| --- | --- |
| Click the cat or tray icon | Opens Pip. |
| Drag the cat | Moves it on the desktop. Pip remembers its location. |
| Right-click the desktop cat | Opens the care menu. Choose **Pet the cat** to pet it or **Nap** to put it to sleep. Use **Wake** to end a nap. |
| **Chat** | Runs offline commands and sends ordinary messages to the selected AI connection. Rename, Export, and Delete apply to the selected conversation. Use **Copy** beside a completed reply to copy it. |
| **Tools** | Searches the offline catalog and shows upcoming items. Use the star beside a tool to find it again in **Favorites**. |
| **Settings → Companion** | Changes the cat’s name, sets automatic naps, reduces animation, or starts the installed app when you sign in to Windows. |
| **Show cat** or **Hide cat** in the tray menu | Shows or hides the desktop cat. |
| Close the panel or choose **Quit Pip** | Closing the panel leaves Pip in the tray so alerts can fire. **Quit Pip** exits the app. |

Timers, reminders, and events use the Windows clock. If one becomes due while Pip is closed or the computer is asleep, Pip surfaces it after it runs again. Upcoming items appear under **Tools → Up next**. Use `/alerts` to see recent alerts.

## Customize themes and breeds

Open **Settings → Appearance** and choose an interface theme. **Forest**, **Midnight**, **Lagoon**, and **Plum** are dark themes. **Paper** and **Peach** are light themes.

Use **Accent color** to personalize each theme. Pip previews the color while you edit it and remembers a separate accent for each theme when you select **Save appearance**. **Reset color** restores the selected theme’s original accent.

The **Cat breed** picker changes the cat on your desktop and in Pip. Choose from **Orange tabby**, **Persian**, **Scottish Fold**, **Domestic Shorthair**, **British Shorthair**, **Siamese**, **Maine Coon**, **Calico**, and **Sphynx**. The original orange tabby is the default.

In the same section, you can let other windows cover the cat or use **Reset cat position** to bring Pip back to the bottom-right of your primary screen.

## Release history

| Version | Changes |
| --- | --- |
| 1.0.4 | Added the cat care menu, feeding and recovery animations, a searchable conversation drawer, and the custom cat name in AI chat. |
| 1.0.3 | Gave AI chat Pip’s voice and offline command reference. Added conversation names, text export, reply copying, a paw wave, and adjustable automatic naps. |
| 1.0.2 | Added themes with per-theme accent colors, nine cat styles, pet interactions, tool favorites, and overlay controls. Fixed reply crossover when changing AI connections and preserved whitespace in slash-command input. |
| 1.0.1 | Added browser-based ChatGPT account sign-in and plan access. |
| 1.0.0 | Original desktop companion with 74 offline tools and optional API and agent connections. |

## Connect AI

The mode menu at the top of Pip switches between **No AI** and a saved connection. Offline tools are available in every mode. An AI request sends the relevant conversation text, your current cat display name, and Pip’s app instructions to the selected service. Change the name under **Settings → Companion**. The instructions tell the model how to guide you to a slash command. You run the command yourself in Pip. Offline notes, files, and clipboard contents stay local unless you put their text into an AI message.

| Connection | What you’ll need |
| --- | --- |
| 💬 [ChatGPT account](#sign-in-with-a-chatgpt-account) | An eligible plan and browser sign-in. |
| 🔑 [Provider or compatible API](#connect-an-api) | An endpoint, model ID, and credentials when required. Includes OpenAI, Anthropic, and DeepSeek presets. |
| 🖥️ [Ollama](#connect-an-api) | A running Ollama server and the name of an installed model. |
| ⌨️ [Local CLI agent](#connect-a-local-cli-agent) | An installed Codex CLI or Claude Code executable with its supported authentication. |

### Sign in with a ChatGPT account

1. Open **Settings → ChatGPT account → Continue with ChatGPT**.
2. Finish signing in through your browser and grant Pip permission to use your ChatGPT plan.
3. Back in Pip, select a model and choose **Use ChatGPT account**. Select **Load models** if the list is empty.

This uses OpenAI’s browser sign-in for eligible plans without an API key. **Manage usage** opens the ChatGPT usage page. **Disconnect** removes the saved connection credentials from Pip. Windows-backed encryption protects the locally saved tokens. The integration is available for personal or noncommercial local use. [OpenAI’s sign-in documentation](https://developers.openai.com/siwc/token-sharing-open-source)

### Connect an API

1. Open **Settings → AI connections → Add connection**. Select a preset or choose **OpenAI-compatible endpoint** or **Anthropic-compatible endpoint**.
2. Enter a profile name and the exact **Model ID** from the provider or local server. For a custom connection, enter the complete **Full API endpoint** and choose its **Protocol** and **Authentication**. Put the key in **API key** if the endpoint requires one.
3. Choose **Save connection** and then **Test**. An API test sends a short message. Testing from **No AI** asks for one-time confirmation.
4. Select **Use**, or pick the connection from the mode menu. If the server only returns regular JSON, turn off **Stream replies** before testing again.

| Preset | Endpoint | Auth |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1/chat/completions` | OpenAI API key as Bearer. [OpenAI API keys](https://platform.openai.com/api-keys) |
| Anthropic | `https://api.anthropic.com/v1/messages` | Anthropic API key in `x-api-key`. [Anthropic API keys](https://platform.claude.com/docs/en/manage-claude/api-keys) |
| DeepSeek | `https://api.deepseek.com/chat/completions` | DeepSeek API key as Bearer. [DeepSeek API docs](https://api-docs.deepseek.com/) |
| OpenAI-compatible endpoint | Your server’s full Chat Completions URL, often ending in `/v1/chat/completions` | Choose the auth your server expects. |
| Anthropic-compatible endpoint | Your server’s full Messages URL, often ending in `/v1/messages` | Choose the auth your server expects. |
| Ollama | `http://127.0.0.1:11434/v1/chat/completions` or `http://127.0.0.1:11434/v1/messages` | None for a standard local setup. Start Ollama separately and enter the exact tag of an installed model. [Ollama compatibility docs](https://docs.ollama.com/api/openai-compatibility) |

Use HTTPS for remote endpoints. HTTP is supported for loopback servers. Enter credentials in the key field rather than embedding them in an endpoint URL. Claude.ai subscriptions cannot be used to sign in to Pip. [Anthropic’s authentication policy](https://code.claude.com/docs/en/legal-and-compliance#authentication-and-credential-use)

### Connect a local CLI agent

| Agent | Setup |
| --- | --- |
| **Codex CLI** | Install a compatible Windows build and sign in to the CLI. In Pip, add a **Codex CLI** profile. **Test** checks for the executable and required options. [Codex CLI docs](https://learn.chatgpt.com/docs/cli) |
| **Claude Code** | Install a compatible Windows build and make `ANTHROPIC_API_KEY` available to the Pip process before launching it. Add a **Claude Code** profile in Pip. This profile uses API-key authentication. |

If Pip cannot find an agent on PATH, choose **Choose .exe** and select its native Windows executable. Leave the model override blank to use the CLI’s default. Pip starts CLI agents in its own working folder, and their underlying inference may be hosted.

## Offline tool reference

Select an action in **Tools**, or type its slash command into **Chat**. When a command takes an `ID`, use the identifier shown when creating the item or listing existing items. The examples below use `a1b2c3` as a placeholder ID. Use your own future dates for reminders and events. The pipe character `|` separates fields in commands that take two values.

### Time

Durations accept `d`, `h`, `m`, and `s`. You can combine units as in `1h 20m`.

| Tool | What it does | Example |
| --- | --- | --- |
| `/timer` | Starts a countdown with an optional label. | `/timer 25m \| Laundry` |
| `/timers` | Lists pending and paused countdowns and focus timers with their IDs. | `/timers` |
| `/timer-pause` | Stops an active timer while keeping the time it has remaining. | `/timer-pause a1b2c3` |
| `/timer-resume` | Restarts a paused timer from its remaining time. | `/timer-resume a1b2c3` |
| `/timer-cancel` | Removes a timer before it finishes. | `/timer-cancel a1b2c3` |
| `/tea` | Starts a four-minute tea timer. | `/tea` |
| `/stretch` | Starts a 45-minute stretch timer. | `/stretch` |
| `/pomodoro` | Starts a focus session. It defaults to 25 minutes and accepts a custom duration. | `/pomodoro 35m` |
| `/break` | Starts a five-minute break. | `/break` |
| `/long-break` | Starts a fifteen-minute break. | `/long-break` |
| `/focus-history` | Lists completed focus sessions. | `/focus-history` |
| `/stopwatch` | Starts or resumes the shared stopwatch. | `/stopwatch` |
| `/lap` | Records elapsed time as a lap while the stopwatch is running. | `/lap` |
| `/stopwatch-status` | Shows elapsed time and recorded laps. | `/stopwatch-status` |
| `/stopwatch-stop` | Pauses the stopwatch and keeps elapsed time and laps. | `/stopwatch-stop` |
| `/stopwatch-reset` | Resets the stopwatch and clears its laps. | `/stopwatch-reset` |

### Schedule

Use `YYYY-MM-DD HH:MM` and a 24-hour local clock for scheduled dates. Weekly reminders accept `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, and `sat`.

| Tool | What it does | Example |
| --- | --- | --- |
| `/remind` | Sets a one-time reminder after a duration or at an exact local date and time. | `/remind in 20m \| Call Sam` |
| `/daily` | Repeats a reminder every day at the given local time. | `/daily 09:30 \| Water plants` |
| `/weekly` | Repeats a reminder on the given weekday and local time. | `/weekly fri 15:00 \| Weekly review` |
| `/agenda` | Lists upcoming events and reminders in time order. | `/agenda` |
| `/today` | Lists events and reminders dated today in Windows local time. | `/today` |
| `/reminders` | Lists pending reminders and their IDs. | `/reminders` |
| `/reminder-delete` | Removes the reminder with the given ID, including its future repeats. | `/reminder-delete a1b2c3` |
| `/event` | Schedules a local event with a label and a start time. | `/event 2027-01-15 15:30 \| Dentist` |
| `/event-move` | Reschedules the selected event to a new time. | `/event-move a1b2c3 \| 2027-01-15 16:00` |
| `/event-delete` | Removes the selected event. | `/event-delete a1b2c3` |
| `/alerts` | Shows recent alerts and the time each item was due. | `/alerts` |
| `/date` | Displays today’s full date. | `/date` |
| `/week` | Shows the ISO week number and its week-year. | `/week` |
| `/days-until` | Counts calendar days between today and a date. Past dates return a negative count. | `/days-until 2027-01-15` |
| `/date-add` | Adds or subtracts a whole number of days from a date. | `/date-add 2027-01-15 \| -7` |
| `/world` | Displays the current local time for an IANA time zone. | `/world Asia/Tehran` |

### Lists

| Tool | What it does | Example |
| --- | --- | --- |
| `/task` | Adds a checklist item. | `/task Buy groceries` |
| `/tasks` | Lists open checklist items and their IDs. | `/tasks` |
| `/task-done` | Marks a task complete. | `/task-done a1b2c3` |
| `/task-reopen` | Moves a completed item back to the open list. | `/task-reopen a1b2c3` |
| `/task-done-list` | Lists completed checklist items. | `/task-done-list` |
| `/task-delete` | Removes the selected checklist item. | `/task-delete a1b2c3` |
| `/note` | Saves a text note locally. | `/note Ideas for Monday` |
| `/notes` | Lists saved notes and their IDs. | `/notes` |
| `/note-find` | Searches note text without regard to capitalization. | `/note-find monday` |
| `/note-edit` | Replaces the selected note’s text. | `/note-edit a1b2c3 \| Updated ideas` |
| `/note-delete` | Removes the selected note. | `/note-delete a1b2c3` |

### Numbers

| Tool | What it does | Example |
| --- | --- | --- |
| `/calc` | Evaluates arithmetic with parentheses, `+`, `-`, `*`, `/`, `%` for remainder, and `^` for powers. | `/calc (12 + 8) * 2` |
| `/convert` | Converts compatible length, mass, volume, time, or temperature units. | `/convert 5 km mi` |
| `/tip` | Takes a bill amount followed by a tip percentage. Shows the tip and total. | `/tip 48 18` |
| `/split` | Divides the amount evenly by the given whole number of people. | `/split 83.50 4` |
| `/discount` | Takes the original price followed by a discount percentage. Shows the sale price. | `/discount 80 25` |
| `/percent` | Takes a percentage followed by a number and calculates that percentage of the number. | `/percent 15 60` |
| `/average` | Returns the arithmetic mean of space-separated numbers. | `/average 2 4 6` |
| `/random` | Picks an integer between two inclusive bounds. | `/random 1 20` |
| `/coin` | Returns heads or tails. | `/coin` |
| `/dice` | Rolls the specified number of dice and shows individual rolls and their sum. | `/dice 2d6` |

Conversion units include `mm cm m km in ft yd mi`, `g kg oz lb`, `ml l fl-oz gal`, `s min h d`, and `c f k`. Here `gal` and `fl-oz` are US units.

### Text

For tools that work on multiple lines, put one item on each line in the tool form. In Chat, use **Shift+Enter** for a line break.

| Tool | What it does | Example |
| --- | --- | --- |
| `/words` | Counts whitespace-separated words. | `/words Hello from Pip` |
| `/chars` | Counts Unicode code points, including spaces. | `/chars Hello Pip` |
| `/lines` | Counts newline-separated lines. | `/lines text` |
| `/reading` | Estimates reading time at 220 words per minute and rounds up. | `/reading text` |
| `/clean` | Trims whitespace, condenses extra spaces and tabs, and reduces consecutive blank lines. | `/clean text` |
| `/upper` | Converts text to uppercase. | `/upper hello pip` |
| `/lower` | Converts text to lowercase. | `/lower HELLO PIP` |
| `/title` | Capitalizes the first letter of each word. | `/title a day with pip` |
| `/sort` | Sorts lines using your locale’s text ordering. | `/sort text` |
| `/unique` | Removes exact duplicate lines and keeps the first occurrence. | `/unique text` |
| `/slug` | Turns text into a lowercase, dash-separated URL slug. | `/slug A Day with Pip!` |
| `/url-encode` | Percent-encodes a string for use in a URL component. | `/url-encode hello pip` |
| `/url-decode` | Decodes percent-encoded text. | `/url-decode hello%20pip` |
| `/uuid` | Generates a random UUID. | `/uuid` |

### Desktop

| Tool | What it does | Example |
| --- | --- | --- |
| `/copy` | Copies the supplied text to the Windows clipboard. | `/copy Hello from Pip` |
| `/paste` | Shows text from the current Windows clipboard. | `/paste` |
| `/find-files` | Prompts for a folder, then finds matching filenames in that folder and its subfolders. The search returns up to 100 matches and scans up to 20,000 entries. | `/find-files invoice` |
| `/pin` | Gives you a dialog to select a folder, Windows executable, or Windows shortcut to save with a label. | `/pin Work folder` |
| `/shortcuts` | Lists your saved shortcut labels and IDs. | `/shortcuts` |
| `/open` | Opens the saved app or folder using the matching shortcut ID. | `/open a1b2c3` |
| `/unpin` | Removes the shortcut from Pip. The target remains on disk. | `/unpin a1b2c3` |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The ChatGPT login browser closes or the model list is empty | Return to **Settings → ChatGPT account**. Check that the connection shows **ChatGPT plan connected**, then select **Load models**. Model access depends on the account and workspace. |
| The API test returns an authentication error | Confirm the provider, key, and authentication header. A billed API key and a ChatGPT account connection are separate options. |
| The server returns a route or model error | Check that the URL includes the complete API route, the protocol matches the server, and the model ID or local tag exists. |
| Ollama cannot be reached | Confirm Ollama is running on the configured loopback port and the model is installed. |
| Pip does not find a CLI | Confirm that it is installed and use **Choose .exe** to set its executable path. |
| Packaging cannot find the C# compiler | Check that the Windows .NET Framework compiler exists at the path listed in the build prerequisites. |
| The cat or an alert seems missing | Check the Windows notification area. Choose **Show cat** from Pip’s tray menu, or use `/alerts` to review alerts. |

The project runs locally, and its data lives in the Electron Windows user-data folder. API keys and sign-in tokens use Windows-backed encryption. Keep credentials, local state, and chat history out of bug reports and GitHub commits.

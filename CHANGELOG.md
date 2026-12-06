# Pip changelog 🐾

## 1.0.4 · A little more life 🐈

### Added

- **Cat care menu.** Right-click the desktop cat to pet, play, wave, stretch, groom, give a treat, serve a meal, give medicine, or toggle nap time.
- **New animations.** Watch the cat reach for a treat with both paws, open their mouth, chew, and lick their lips. Meals, medicine, stretching, and grooming each have their own animation and support reduced motion.
- **Virtual health.** Pip can get hungry or sick when a meal is overdue. Food relieves hunger, and medicine helps a sick cat recover. Care state survives a restart.
- **Your cat’s name in AI chat.** ChatGPT account, API, and CLI requests use the display name saved under **Settings → Companion**.
- **Searchable chat drawer.** Find saved chats by title or message text, skim previews, or start a new chat. Use **Ctrl+K** or **Chats** to open it.

### Fixed

- Dragging ends cleanly if the pointer is interrupted and saves the final position.
- Opening Tools from the tray works while the panel is still loading.
- Sending another AI message preserves earlier unanswered messages. Switching connections restores the interrupted draft when the composer is empty.
- An older offline result can no longer replace the most recent tool result. Timer and shortcut lookups accept uppercase IDs.
- Chat deletion errors appear in the panel, and clicked notifications release their stored reference.

## 1.0.3 · Pip finds its voice 🐱

### Added

- **Pip-aware AI.** ChatGPT account, API-key, and CLI chat use Pip’s voice and know how to guide you through the app and its offline commands. You stay in control of running local actions.
- **Conversation names.** Rename saved AI chats in the conversation bar.
- **Text export.** Save a conversation as a plain-text file on your PC.
- **Copy replies.** Copy a completed Pip reply from the message itself.
- **Paw wave.** Select **Wave** and Pip waves back.
- **Automatic nap controls.** Choose how long Pip waits before napping, or switch automatic naps off under **Settings → Companion**.

## 1.0.2 · A new look for Pip 🎨

### Added

- **Themes.** Choose from six interface themes and save a different accent color for each under **Settings → Appearance**.
- **Cat styles.** Pick from nine looks, including the original orange tabby, Persian, Scottish Fold, Domestic Shorthair, British Shorthair, Siamese, Maine Coon, Calico, and Sphynx.
- **More ways to hang out.** Play with Pip, give Pip a treat, or put Pip down for a nap and wake them when you’re ready.
- **Favorite tools.** Star the offline tools you use most and find them in the **Favorites** filter.
- **Desktop controls.** Toggle always-on-top and reset the cat’s position from **Settings → Appearance**.

### Fixed

- Switching AI connections clears the previous connection’s in-progress reply.
- Slash commands preserve spaces in text input, including trailing spaces.
- The calculator rejects adjacent numbers when they lack an operator.

## 1.0.1 · ChatGPT account sign-in 💬

- Added browser-based sign-in for eligible ChatGPT plans, so a ChatGPT account can power Pip’s chat without an API key.
- Added model selection, usage management, and a disconnect control.

## 1.0.0 · Pip’s first release 🐱

- Introduced Pip, a draggable Windows desktop cat you can pet, hide, or open from the tray.
- Shipped **74 offline tools** for timers, reminders, events, checklists, notes, calculations, text, clipboard actions, file search, and shortcuts.
- Added optional AI chat through API profiles, local endpoints, and compatible installed CLI agents.
- Added local conversation history and Windows-backed encryption for saved API keys.

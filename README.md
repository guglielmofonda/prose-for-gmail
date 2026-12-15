# Prose for Gmail

Review a Gmail draft one sentence at a time. Click **Prose** beside the three-dot menu to highlight wording that feels stiff or generic. **Insert** places a suggestion directly into the draft. **Skip** keeps your wording, and Gmail’s Undo reverses an insertion.

![A sample Gmail draft with two highlighted sentences. The Prose card suggests “Does Thursday work for you?” and offers Skip and Insert.](Preview.png)

*The preview uses a synthetic draft. Prose suggests edits to the writing. It cannot determine who wrote it.*

## Install on macOS

You’ll need **Arc, Aside or Google Chrome**, Apple’s **Xcode Command Line Tools**, and a [Slashy API key with Prose access](https://labs.slashy.com/keys). Each review uses Slashy credits. Node.js is only needed to run the tests.

1. Download the [Mac release](https://github.com/guglielmofonda/prose-for-gmail/releases/latest) and extract it to a folder you’ll keep. You can also clone this repository.
2. From that folder, run `./Helper/install.command` in Terminal. It compiles the Swift helper and registers it with Arc, Aside and Chrome if their profiles exist. If you add another browser later, rerun the installer. If the Swift compiler is missing, run `xcode-select --install` first.
3. Open `arc://extensions` or `chrome://extensions`, turn on **Developer mode**, and select **Load unpacked**. Choose the **Prose** folder containing `manifest.json`.
4. In the extension settings, save your Slashy key. Click **Try connection**. This checks model access without sending a draft.
5. Click **Open Gmail** or refresh an existing Gmail tab. Open a compose window or inline reply. Click **Prose**, then **Insert** on a suggestion you want to keep.

## What happens to a draft?

Clicking **Prose** sends the active draft’s body through a local Mac helper to Slashy over HTTPS. [Slashy requires API requests to originate outside the browser](https://labs.slashy.com/docs/authentication). The browser starts the helper for each request using native messaging. The helper opens no listening port and keeps no draft history.

| Stays on your Mac | Goes to Slashy |
| --- | --- |
| The comparison, highlights, edits, and Insert or Skip choices | The draft body selected for review, rewrite instructions and API authentication |
| Subject line, recipient fields and attachments | Text pasted into the draft body, even if it contains a signature or thread history |

Prose skips signatures and quoted replies that Gmail marks. Your key is stored in local extension storage, which is not an encrypted vault. You can remove it in settings. The extension never clicks Send.

## Editing behavior

- **Keep typing.** If the draft changes during a review, Prose asks you to review again before inserting anything.
- **Keep control of links.** Matching words at the edges of an edit stay in place. If an insertion touches a link, Prose asks for confirmation. Formatting within the replacement may change.
- **Review the facts.** Prose skips some changes involving numbers, URLs, or paragraph boundaries. Check the remaining suggestions before sending. The draft limit is 12,000 characters.

## Troubleshooting

Click **Try connection** to check Slashy model access through the Mac helper. The check sends no email and uses no review credits. **Copy context for agent** puts troubleshooting details on the clipboard. Paste them into a chat of your choice. If clipboard access is blocked, copy the selected text manually.

The report includes the extension version and ID, browser engine, platform, saved-key presence, the latest test and most recent failed check in this tab, and repair steps. The latest Gmail review failure code and time stay in browser session storage until a successful review, key change or session reset. The report excludes keys, email content, raw errors and local user paths. A successful connection check alone cannot verify credits or draft editing.

| What you see | What to try |
| --- | --- |
| No Prose button after setup or an update | Reload the extension, then refresh Gmail. Look in an open draft’s bottom toolbar. |
| Helper missing or blocked | Compare the loaded extension ID with the registered origin. Run `./Helper/install.command` from the matching folder if registration is missing or stale. |
| Slashy returns 401, 403 or 402 | For 401, check the saved key. For 403, check model access. For 402, check your Slashy credits. |

## Develop and test

[Prose/](Prose/) contains the Manifest V3 extension. [Helper/](Helper/) contains the Swift native messaging host and its installer. The [browser tests](tests/gmail.cjs) load the real extension into isolated Chromium with a synthetic Gmail page and simulated Slashy responses. No inbox, API key or credits are needed.

```sh
npm ci
npx playwright install chromium
npm test
```

Set `CHROMIUM_PATH` if you want to use an existing compatible Chromium executable. The suite covers toolbar placement, multiple drafts, Insert and Undo, link confirmation, keyboard navigation and API errors.

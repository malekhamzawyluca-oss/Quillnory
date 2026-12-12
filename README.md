# Quillnory

A Windows assistant that turns your files into checklists, study cards and short briefs. Click a line number to read the original passage. Close the app and pick up where you left off.

**[Download Quillnory for Windows x64](https://github.com/malekhamzawyluca-oss/Quillnory/releases/download/v0.2.0-beta.1/Quillnory-0.2.0-beta.1-windows-x64.zip)** · [Release notes and SHA-256](https://github.com/malekhamzawyluca-oss/Quillnory/releases/tag/v0.2.0-beta.1) · [Quick start](docs/QUICKSTART.txt) · [Desktop preview](docs/window.png)

[![Windows beta](https://github.com/malekhamzawyluca-oss/Quillnory/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/malekhamzawyluca-oss/Quillnory/actions/workflows/windows.yml)

![A checklist built from two science fair documents. Each task opens the line it came from.](docs/checklist.png)

## Try it in a minute

1. Extract the **entire ZIP** into a new folder. Close any older copy, then open **Quillnory.exe**. This portable beta is unsigned. Use **Settings → Create shortcut** for a desktop icon.
2. Select **Routines → Find marked tasks → Try example → Find tasks**. This works without an account, model or API key.
3. Check off a task and open its line number. Start a new chat and use **Resume** to return to the list.

For AI replies, open [Ollama](https://ollama.com/) with a local chat model installed. In the top bar, choose **Local chat setup → Check connection**. The app can start an installed Ollama engine in its standard Windows locations. No model weights are bundled.

## What you can do

| You have | Try | What you get |
| --- | --- | --- |
| Meeting notes | **Action list** | Tasks with owners and dates where the notes mention them. Edit a task or restore the original wording. |
| A chapter or handout | **Study cards → Practice** | Answer first, reveal the answer, then choose **Got it** or **Review again**. [See a card](docs/practice.png). |
| Several documents | **Source brief** | Key points with links to the lines behind them. Review **Copy with quotes** before copying. |
| Two file versions | **Compare → Compare lines** | An offline line-by-line comparison. **Draft question** prepares a question for your local model. |
| A recurring job | **Save routine** | Keep the instructions and format. **Use again** starts with fresh inputs. |
| A tricky question | **Think** or **Think again** | Give a supported model more time for one reply or the current chat. Press **Esc** to stop. |

Try typing `=0.1+0.2` in a blank chat. The calculator works locally, as do list cleanup, text comparison, JSON formatting, full-text document search and marked checklists. To import flashcards without a model, paste one `question :: answer` pair per line into **Local tools → Import study cards**.

Press **Ctrl + /** to search actions, **Ctrl + J** for routines, **Ctrl + K** for chat search or **Ctrl + M** for memory.

## Teach a preference

Send this in a regular chat and review it before saving.

> Correction for club update: Use two short lines. Start the first with “Done |” and the second with “Next |”.

Open a new chat and type “Write a club update. We printed the posters. Tomorrow we will invite the teams.” Inspect the matched preference, change its topic, disable it or undo an edit under **Memory**. [Watch the memory example from the first beta](docs/walkthrough.gif).

## How source checks work

Choose up to six text, code or selectable-text PDF files. **Find** searches full local copies. For longer material, the model sees selected excerpts. A citation such as `B:L3` opens line 3 in the second file. File labels refer to that particular message.

AI routines request an exact quotation for each item. Quillnory checks the quotation against the text sent to the model and omits unmatched items. If the whole response fails this check, it can retry once. Regular chat checks whether cited lines were supplied. **A matching quote or line cannot prove a claim.** Open the source and check important answers.

Limits are 180,000 characters per source and 480,000 total. Pasted routine notes take one slot. PDFs can be up to 100 pages and 15 MB each. Scans need OCR. Line comparison accepts 1,000 lines and 50,000 characters per side.

## Your data

- The public build sends model requests to Ollama at `127.0.0.1:11434`. Cloud models are filtered out. There is no subscription login, paid fallback or model-controlled shell.
- Saved chats, attached text, progress, templates and memories are stored unencrypted in `%LOCALAPPDATA%\Quillnory\library.sqlite`. Anyone with access to your Windows account can read them. **Temporary** skips saved conversation history and memory.
- Unsent drafts stay in the current window when switching saved chats. Closing the app clears them. Review names and quotations before copying or exporting. Never publish a profile or paste credentials.

## Build and test

Use Windows x64, x64 Node.js 24.12 or newer and npm. In the project root, run

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run verify
```

Run `npm.cmd start` for development. With Ollama and a local model running, `npm.cmd test -- --model` adds a live arithmetic check. The offline verifier checks the archive, compares the packaged files, runs the tests in the shipped runtime and opens the desktop UI with an isolated test profile.

To verify a download, run `Get-FileHash .\Quillnory-0.2.0-beta.1-windows-x64.zip -Algorithm SHA256` in its folder. Compare the result with the matching `.sha256` on the release page. Discard the ZIP if the hashes differ.

To test current code on GitHub, open [Windows beta](https://github.com/malekhamzawyluca-oss/Quillnory/actions/workflows/windows.yml), select **Run workflow**, choose **main** and start the run. **Re-run jobs** repeats the commit shown on that run. Published versions retain their original downloads.

## Project and credits

Our goal is to compete with general-purpose assistants such as Hermes Agent on everyday Windows tasks, particularly repeat work with local documents. Quillnory is independent. The screenshots use fictional notes. When reporting a problem, include your Windows version and steps with sample data.

The source uses the [MIT license](LICENSE). Local model discovery and launch logic adapt an earlier [MIT-licensed Windows project](licenses/Kairo-MIT.txt). The portable distribution includes the Electron license and Chromium notices beside the executable. Additional dependency, font and icon notices are in `resources/app/NOTICES.txt`. Ollama and model weights have their own licenses.

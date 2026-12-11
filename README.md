# Quillnory

A Windows assistant that remembers your preferred format, finds exact quotes in local documents, and chats with an Ollama model on your PC.

**[Download for Windows x64](https://github.com/malekhamzawyluca-oss/Quillnory/releases/download/v0.1.0-beta.1/Quillnory-0.1.0-beta.1-windows-x64.zip)** · [Release notes and checksums](https://github.com/malekhamzawyluca-oss/Quillnory/releases) · [Quick start](docs/QUICKSTART.txt) · [See the desktop](docs/window.png)

[![Windows beta](https://github.com/malekhamzawyluca-oss/Quillnory/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/malekhamzawyluca-oss/Quillnory/actions/workflows/windows.yml)

![Saving a club-update format and using it again with different notes after reopening Quillnory](docs/walkthrough.gif)

## Try it

1. Download the Windows x64 ZIP from **Releases**, extract the entire folder, and open **Quillnory.exe**. The beta executable is unsigned. Use **Settings → Create shortcut** to add a desktop icon.
2. Try **Clean a list**, **Compare text** or **Format JSON** right away. For chat, run [Ollama](https://ollama.com/) with a local chat model. Select the model in the top bar. Quillnory can also start an installed Ollama engine from its standard Windows locations.
3. Send the following correction and review it before saving.

> Correction for club update: Use two short lines. Start the first with “Done |” and the second with “Next |”.

Open a new chat and type “Write a club update. We printed the posters. Tomorrow we'll invite the teams.” You can inspect the matched preference, edit or disable it, or undo an edit under **Memory**.

## Check a quotation

Attach a UTF-8 text file or a PDF with selectable text. Select **Find**, type a phrase, and open a line number to read the surrounding passage. **Add to draft** inserts the quotation with its filename and line number. This search runs locally without a model.

When you ask a model about a long document, it receives selected excerpts. Click a citation to check the local copy. PDF line numbers refer to extracted text. Scans need OCR first. File limits are 180,000 extracted characters and up to 100 pages or 15 MB per PDF.

## Privacy and controls

- Model requests go to Ollama at `127.0.0.1:11434`. Install a local model separately. The model picker filters cloud models. Use **Esc** to stop generation.
- Chats, selected document text, saved prompts and memories live in `%LOCALAPPDATA%\Quillnory\library.sqlite`. The SQLite file is unencrypted and accessible to your Windows account.
- Use **Temporary** to skip saved history and memory. The model can produce text. Choosing files, copying, exporting chats and creating a shortcut are user actions.
- Generated answers can be inaccurate. Verify citations and important claims against the source.

## Build and test

Use Windows x64 with x64 Node.js 24.12 or later and npm. From the project root run

```powershell
npm ci
npm test
npm start
```

With Ollama and a local model running, `npm test -- --model` also checks a live arithmetic reply. Close Quillnory and run `npm run build` for a portable ZIP and SHA-256 checksum in `dist`. Run `npm run verify` to check the ZIP, compare the extracted app with the build inputs and run the offline tests inside the packaged runtime.

To check a downloaded ZIP, open PowerShell in its folder and run the command below. Compare the result with the first 64 characters of the matching `.sha256` file on the release page. If they differ, discard the ZIP.

```powershell
Get-FileHash .\Quillnory-0.1.0-beta.1-windows-x64.zip -Algorithm SHA256
```

The desktop demo uses fictional club notes. To report a problem, include your Windows version and steps to reproduce it with sample content. Keep personal chats, files, account details and the SQLite database private.

## License and acknowledgments

Quillnory's source is under the [MIT license](LICENSE). The local model discovery and launch logic adapts an earlier [MIT-licensed Windows project](licenses/Kairo-MIT.txt). The portable distribution includes the Electron license and Chromium notices alongside the executable. Additional dependency, font and icon notices are in `resources/app/NOTICES.txt`. Ollama and model weights are separate downloads governed by their respective licenses
this is hopefully hermes agent killer

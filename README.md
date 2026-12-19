# PresentNow

A single-file, offline presentation console for a laptop and an audience display. Build slides and run a show with no account, server, or internet connection.

## Start a show

Download **PresentNow.html** from [Releases](https://github.com/rhomurl/PresentNow/releases/latest) or build it from source with Node.js 22 or later using `node scripts/build.mjs`. Open the HTML file in desktop Google Chrome. The editable starter deck uses simple colors and gradients. For phone control, download the release ZIP and extract the whole folder. Use the title menu to start a new presentation or import an existing backup.

1. Choose the presentation title → **Check show**. This checks images, the start of each media file, volume, blackout and local save status. Export a backup and rehearse full playback with the actual equipment.
2. Set the projector to extend the desktop. Select a slide and choose **Present**. Allow the popup if prompted. Drag the audience window to the other display. Double-click the slide there to enter full screen. Leave the controls open on your laptop.
3. Use the arrows to advance manually. The orange play button starts timed playback. Choose **Playback → Loop slides** to repeat the whole sequence. Press **B** for a black picture and press it again to return. Black screen leaves audio playing.
4. Select **End show** when finished. On a single screen, use **F** to preview and **F** or **Esc** to leave.

OBS can capture the **PresentNow — Audience** window. Audio plays in the editor window. Capture the browser's audio once if your stream needs sound. PresentNow has no native OBS plugin or streaming service.

## Use a phone as a remote

The optional helper runs on the presentation computer with Node.js 22 or newer. The regular HTML app works independently. Use a trusted private Wi-Fi network or personal hotspot that lets devices communicate. No internet access or phone installation is needed.

1. Leave the show open in Chrome. On macOS, double-click **Phone Remote.command** and leave Terminal open. On other systems run `node remote/server.mjs` in this folder.
2. Click the **phone icon** near Present or choose **Phone remote** in the title menu. Click **Pair phone**. If prompted, allow local network access for this session.
3. Scan the QR code with the phone camera. Alternatively open the displayed HTTP address and enter the eight-digit code. QR generation is optional and uses `qrencode` if installed on the laptop.
4. Use **Present** on the laptop to open the audience window. **Preview** on the phone means the projector output is not active. Tapping a slide in **Slides** shows it immediately. **Music** chooses a song and **Effects** triggers sound pads. The laptop plays all audio.
5. Keep the phone browser in the foreground. The remote reconnects after a brief interruption. Check the current slide before repeating a cue. If Wi-Fi drops, use the laptop controls. When done, click the phone icon → **Disconnect phone** and press Control-C in Terminal.

The phone shows **Live** and **Up next** previews. Tap a thumbnail in **Slides** to send it directly to the audience. The orange border marks the selected slide. Blackout hides the current preview while the grid stays visible to the operator. Video and timers update as periodic snapshots with a short delay. The remote does not stream audio or reproduce transitions. Keep the paired phone private because it can see the entire deck.

Pairing permits one phone per session. The local HTTP connection is unencrypted. Keep pairing codes private, avoid shared venue networks and never forward these ports. The helper uses loopback port 43170 for the editor. Pairing opens port 43171 on the selected private IPv4 interface. The phone receives reduced slide images, slide labels (which may include slide text), track and effect names, and playback state. Notes and media files stay on the laptop. Disconnect before changing shows. After reloading the editor, allow up to 15 seconds for the previous session to close before pairing again.

## Edit slides

- **Grid** shows current and next previews above numbered thumbnails. Start with **Auto fit** or choose three to six columns on desktop. Click a thumbnail to show it immediately. Drag to reorder. Press **G** to switch to **Editor** for a larger slide, a sidebar and private notes. Your view and column choices are saved locally.
- **Styles** previews six combinations of background, font and colors. Apply one to a new title, the selected text slide or all eligible text slides. Slides with uploaded images or videos keep their artwork. Undo with Cmd or Ctrl + Z.
- Add or duplicate a slide. Drag thumbnails to reorder or use the slide options menu. Click a layer to edit it and drag to move it. The layer list in slide options also reaches obscured items.
- **Text** supports size, typeface, weight, italics, alignment, color, background color and width. **Background** supports solid colors, gradients, and images.
- **Media** adds image layers, one video background, and one audio track per slide. Use this menu again to remove tracks or loop them. Try JPEG or PNG, H.264 MP4, and MP3. Actual playback depends on browser codecs. Slide media stops when you change slides.
- **Bible verse** accepts a reference, a same-chapter range, or keywords. Each verse gets an editable slide with its reference. Check contrast on your chosen background.
- **Timer** adds one countdown. It starts on entering the slide in a show. Use the small controls below the slide to rehearse, pause or reset it. During automatic playback a timer sets the slide length. Other slides use the slide time in seconds. Non-repeating audio and video always get time to finish.
- Fade, slide, zoom, cut (None), transition duration, volume, slide time and looping are show-wide settings. A slide selection or applied edit is visible immediately while presenting.

## Import a PDF or PowerPoint presentation

Choose **Media → Import PDF or PPTX**. The same command is in the presentation and slide menus. Files are processed locally. Select the pages you want, then choose **Insert slides**. They appear in source order after the selected slide. During a show the audience stays on the current slide. Undo removes the batch.

- **PPTX** brings in standard text boxes, many pictures and speaker notes. Each text box uses a single style. Fonts may be substituted. Background artwork and simple shapes can become one background. Charts, tables, cropped images, complex layouts, animations and embedded media may change or be omitted. For a closer visual match, export from PowerPoint as PDF and choose **Original appearance**.
- **PDF → Editable text** turns selectable text into editable lines or fragments on a replaceable background. Check wrapping, alignment, fonts and colors. Image-only pages, outlined letters and some rotated pages remain artwork. There is no OCR.
- **PDF → Original appearance** renders each page as one background. You can add text over it. Replacing that background removes the rendered page.

Click a text layer to edit its words, font, color or size. Use **Background** to replace the backdrop. Review every slide before presenting. Large imports can slow playback while the previews are being prepared. Import before the event and export a backup.

### Work with multiple slides

In Grid, click **Select** or choose **Slide options (…) → Select multiple slides**. Click thumbnails to toggle them. Shift-click selects a range. Cmd-click or Ctrl-click also starts a selection. Use **Duplicate**, **Move**, **Background**, **Export** or **Delete**, then **Done** or Esc. Undo reverses one group change. The live slide is protected from group deletion. Applying a background to a selection replaces artwork and videos on those slides.

### Share slides

Click the presentation title → **Export PDF or PPTX** for the whole show, or select slides and click **Export** for a subset. PowerPoint keeps text boxes, picture layers, speaker notes and replaceable backgrounds. Text baked into an image stays in that image. Gradients are rendered as background images. Fonts can vary on another computer. PDF creates static 1920 × 1080 images without notes. Both formats use still frames and starting countdown values. Keep a .presentnow backup for the original media and playback settings.

## Run audio independently

The **Audio** panel lists your playlist. Click a song to play it and click it again to pause. Scroll the list for more songs. Choose **+** beside Music to add one or more local audio files. **Manage** lets you reorder and remove songs. The library starts empty. Use the white play button for music and the orange one for slides. The music Repeat button cycles through off, repeat playlist, and repeat current track.

Music continues through slide changes, blackout and End show. Audio settings are outside slide undo. The sound effects can overlap music or each other. Select the sliders beside **Sound effects** to upload a replacement or restore a default. Use the music and effects volume controls separately. The master control affects all audio, including the current slide. On small screens, open the sliders in the header to find the audio panel.

## Find scripture

Try Luke 2:10-14, the words *great joy*, or the exact phrase *"great joy"*. Search is case-insensitive and matches all whole words in a verse. Click a result, then Insert. WEB is bundled offline.

NIV and ESV search your own saved passages. The online link opens [Bible Gateway](https://www.biblegateway.com/) with your query and translation. This is optional and needs internet access. Paste an authorized verse under **Add a passage**, or import UTF-8 .txt or .tsv files with one verse per line. Use the full English book name, a space, chapter and verse, a space or tab, then text. For example, `John 3:16 [your authorized text]`. Importing the same reference replaces its saved text. These personal collections stay in browser storage and are excluded from backups. Inserted slides and their texts are included. Keep your original files. See [Biblica](https://www.biblica.com/permissions/) and [Crossway](https://www.crossway.org/permissions/) for usage terms.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Right / Space / Page Down | Advance |
| Left / Page Up | Previous |
| Home / End | First / last slide |
| G | Switch between Grid and Editor on the laptop |
| P | Play or pause slideshow |
| F | Toggle full screen |
| B | Toggle black picture |
| M | Play or pause music |
| Comma / period | Previous / next song |
| 1 / 2 / 3 | Ping / double ping / chime |
| 4 / 5 / 6 | Buzz / rise / fall |
| 7 / 8 / 9 | Pop / tick / bell |
| Shift + 1 / 2 / 3 | High / low / pulse |
| 0 | Stop all effects |
| X | Mute or unmute all sound |
| Minus / plus | Master volume down / up by five points |
| / | Open Bible search in the editor |
| ? | Open shortcut help in the editor |
| Cmd or Ctrl + D | Duplicate slide |
| Cmd or Ctrl + Z / Shift + Z | Undo / redo |
| Cmd or Ctrl + S | Export backup |

Click outside text and settings fields to resume shortcuts. The editor or audience window must have focus. These are local shortcuts, so they do not fire while another app such as OBS is active.

## Keep your work

One working presentation is autosaved in the browser's local IndexedDB. Keep one editor open. Browser storage can be cleared, and file locations and browser profiles can have separate storage. No changes are written back into the HTML file. Avoid private browsing.

**Export backup** in the title menu creates a .presentnow file with the deck, notes, imported slide media, music playlist and custom effects. Use **Open backup** to restore it. Backups restore their own custom audio and settings. Missing built-ins are added automatically. Older v1 backups keep your existing custom audio. Backups refer to the built-in backgrounds by name. Take the app with your backup so it has the same artwork. Keep the original media until you have rehearsed the restored show. For a live event, test the actual projector, sleep settings, notification settings, audio output and a spare copy beforehand.

## Develop

Use Node.js 22 or later. No network access or package installation is needed to build the standalone app.

```sh
node scripts/build.mjs
node scripts/check.mjs
```

The builder writes PresentNow.html. Open it directly or use the macOS launcher. The twelve default effects are generated locally. Imported media and presentations stay outside the source tree. Keep backups private because they include notes and media.

## Credits

Document import loads bundled copies of PDF.js 5.4.624 (Apache-2.0) and fflate 0.8.2 (MIT) on demand. The gzipped modules in assets/vendor are the npm distribution files pdfjs-dist/build/pdf.min.mjs, pdfjs-dist/build/pdf.worker.min.mjs and fflate/esm/browser.js. See assets/licenses for notices. For the optional browser regression test, install Playwright and pptxgenjs 4 with Chrome available and run `node scripts/test-import.cjs` after building.

The application code is released under the [MIT license](LICENSE). Third-party notices are provided in [assets/licenses](assets/licenses) and in the app's help menu.

- Scripture is the public-domain [World English Bible, Protestant Edition](https://ebible.org/engwebp/) from [eBible.org's verse-per-line archive](https://ebible.org/Scriptures/engwebp_vpl.zip). The included archive is the text compressed with gzip.
- Lucide icons, Inter, Cormorant Garamond, Great Vibes and Luckiest Guy are included with their respective notices.

PowerPoint export uses PptxGenJS 4.0.1 with JSZip and pako. The gzipped pptx module is the npm dist/pptxgen.bundle.js with a local regeneratorRuntime declaration prepended and an export default PptxGenJS statement appended.

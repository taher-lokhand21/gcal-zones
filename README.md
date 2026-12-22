# Calendar Time Zones

A Chrome extension for Google Calendar. When you create an event, a card beside the create box
shows its time in Pacific, Central, Eastern, London, India and China. You can add any other zone.

![The time zone card beside the create box](docs/screenshots/create-box.png)

The screenshots show the real extension over a sample calendar with made-up events.

## Install

It isn't in the Chrome Web Store, so you load it by hand. It takes about a minute.

1. Download `gcal-zones-1.0.2.zip` from the
   [latest release](https://github.com/taher-lokhand21/gcal-zones/releases/latest) and unzip it.
   Put the folder somewhere it can stay, because Chrome runs the extension from there.
2. Open `chrome://extensions` and turn on **Developer mode** in the top right.
3. Click **Load unpacked** and choose the `gcal-zones` folder.
4. Reload any Google Calendar tab that is already open, then click an empty slot.

![Chrome's extensions page with Developer mode on and the extension loaded](docs/screenshots/install.png)

Each Chrome profile needs its own install. To update, replace the files in the folder with the
new release, click the reload arrow on the extension's card, and reload Calendar.

## Using it

- Times follow the create box as you change the date, the times or the event's time zone.
- The event's own zone is blue. A green dot means 8am to 6pm there, amber means 7 to 8am or
  6 to 10pm, and grey means night. A small "Fri" chip means it lands on a different day.
- **More time zones** opens a search. Type a city, country, US state, abbreviation (IST, GST,
  CET) or offset (+5:30), then press Enter or click. To remove a zone, hover its row and click
  the x.
- The copy button puts one line on the clipboard for an email or an invite:
  `Thu, Jan 14: 8am PT / 10am CT / 11am ET / 4pm GMT / 9:30pm IST / 12am China (Fri)`
- The arrow folds the card down to its header.

![Searching for a zone to add](docs/screenshots/search.png)

It also shows in the full editor ("More options", or opening an existing event), and it follows
Calendar's dark theme. All-day events have no time to convert, so the card hides for them.

![The card in the full event editor](docs/screenshots/full-editor.png)

## Privacy

The extension runs only on `calendar.google.com`. It reads the date, time and zone fields from the
event you have open, and it makes no network requests. The one permission it asks for is `storage`,
which holds your zone list and whether the card is folded. Chrome syncs those two settings between
your own computers if you have sync turned on.

## When it stops showing

Calendar has to be in English. The extension finds the fields by their labels ("Start time",
"End time"), so if Google renames them the card disappears until the code is updated. Calendar keeps
working either way. The place to fix it is `findContext` and `readField` in `src/content.js`; please
open an issue if you see it happen.

## Working on it

There is no build step and nothing to install for the extension itself.

- `src/core.js`: time zone math, parsing, formatting and search. No DOM.
- `src/styles.js`: the card's CSS, applied inside a shadow root.
- `src/content.js`: finds the create box, reads it, draws the card and places it.

```sh
npm test                 # unit tests, needs Node 20 or later
PLAYWRIGHT_PATH=<path to node_modules/playwright> npm run test:e2e      # loads it in Chromium
PLAYWRIGHT_PATH=<path to node_modules/playwright> npm run screenshots   # retakes these images
```

`test/make-inject-bundle.js` builds one minified file for trying a change on the live page without
reinstalling.

This is a personal project and has no connection to Google. MIT license.

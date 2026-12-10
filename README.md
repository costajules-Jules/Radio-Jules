# Internet Radio by DJ Jules - Vercel version

## What's in the folder

- `index.html` - the radio page (same page as web-radio.html)
- `web-radio.html` and `Web Radio.bat` - the PC version, offered to visitors via the
  "Download PC version" button and the footer links
- `api/meta.js` - small server function that looks up the "now playing" song title for the page
- `package.json` - tells Vercel to use Node 18 or newer

## Deploy with GitHub (same way as your other Vercel projects)

1. Create a new GitHub repository, e.g. `internet-radio`.
2. Upload these files to it, keeping the `api` folder as a folder.
3. In Vercel: **Add New... > Project**, import the repository.
4. Framework Preset: **Other**. Leave the build settings empty.
5. Click **Deploy**.

## Deploy with the Vercel command line

    cd internet-radio-vercel
    vercel --prod

## Things to know

- Vercel serves the page over https, and browsers block plain-http audio on https pages.
  The web version therefore only lists stations that stream over https.
  Favourites that use http (e.g. Radio Lisboa) will not play there; they still play in the
  local web-radio.html.
- QUIT cannot close a browser tab on a website, so it shows the RADIO OFF screen.
- Settings are saved per website, so the Vercel site starts with the built-in DJ Jules
  defaults. Use Export / Import Settings to move your setup between the local and web versions.
- `api/meta.js` only returns song titles. It refuses local/private network addresses
  and never passes audio through, so it can't be used as a general proxy.
- `api/meta.js` can also serve the single-file radio (internet-radio-simple.html):
  paste this site's address into the "Song-title helper" box at the bottom of that page.

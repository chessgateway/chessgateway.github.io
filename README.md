# ChessGateway – Chess Opening Finder / Eröffnungsfinder

Which chess opening suits you? Enter a Chess.com or Lichess profile and get suggestions based on your own games.
Welche Schacheröffnung passt zu dir? Chess.com- oder Lichess-Profil eingeben und Vorschläge aus den eigenen Partien bekommen.

**https://chessgateway.github.io/**

Static site, no server, no tracking. Everything runs in the visitor's browser.

- `docs/` – the published site
- `tools/catalog.txt` – openings, lines and descriptions
- `tools/verify-lines.js` – checks every line for legality and rates it with Stockfish
- `tools/lichess-stats.py` – win rates per rating band from the Lichess open database
- `node tools/build.js` – rebuilds the data file and HTML pages from `tools/`

- `tools/theory.js` – theory positions and move explanations from Wikibooks (CC BY-SA 4.0)

Licence: GPL-3.0 for the code; `docs/theory.json` and `tools/data/wikibooks*.json` are CC BY-SA 4.0 (Wikibooks contributors). Third-party parts and their licences are listed on the site's privacy page.
Not affiliated with Chess.com or Lichess.

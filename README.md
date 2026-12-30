# Kindle Games

Live page: https://tuongphanbase.github.io/kindle/ (bảng tin: https://tuongphanbase.github.io/kindle/bangtin.html)

A "Kindle Home" page of light games for the Kindle web browser (and any other e-ink or low-power browser):

- **Cờ Gánh**: the Vietnamese capture-by-conversion game (gánh, vây and mở rules), against the computer or a friend
- **Cờ Hùm**: one Hùm (tiger) against 16 Trâu (buffaloes); play either side
- **Caro**: five in a row on a 15×15 board
- **Nối Ô**: Dots & Boxes, 3×3 to 6×6
- **Khoanh Số**: find and circle the numbers in order, against the clock
- **Mê Cung**: random mazes in four sizes
- **Nối Hình**: Onet-style tile matching (paths with at most two turns)
- **Sudoku**: three difficulties, with notes, check and hints
- **Xếp Bài**: Klondike Solitaire, draw 1 or draw 3
- **Cờ Lật**: Reversi / Othello against the computer or a friend
- **Cờ Đam**: 8×8 checkers with compulsory and multiple jumps
- **Bốn Liên Tiếp**: Connect Four
- **Xếp Số**: the sliding 15-puzzle in 3×3, 4×4 and 5×5
- **Tắt Đèn**: Lights Out, getting harder each puzzle
- **Cờ Úp**: Chinese chess with face-down pieces
- **Xì Dách**: Vietnamese Blackjack against the dealer
- **Đẩy Hộp**: Sokoban, 13 levels (all checked solvable)
- **Nonogram**: picture logic puzzles, 5×5 to 10×10
- **Takuzu**: binary 0/1 puzzles, all solvable by logic
- **Hải Chiến**: Battleship against the computer
- **Nhảy Quân**: Peg Solitaire, cross and French boards
- **Đoán Chữ**: Hangman in English or Vietnamese (without accents)
- **Đoán Mã**: Mastermind, three levels
- **Tiến Lên**: the Southern Vietnamese card game against three computer players
- **Bầu Cua Tôm Cá**: the Tết dice betting game
- **Lô Tô**: Vietnamese bingo against two computer players
- **Cờ Cá Ngựa**: Ludo for 2–4 players or against the computer
- **Cờ Vây**: Go on 9×9 or 13×13, with a beginner computer player
- **Cờ Cối Xay**: Nine Men's Morris
- **Ultimate Tic-Tac-Toe**
- **FreeCell**
- **Lật Hình**: memory pairs, 1 or 2 players
- **Killer Sudoku**, **KenKen**, **Futoshiki**, **Skyscrapers**: number puzzles, each with exactly one solution
- **Star Battle** and **Akari (Light Up)**
- **Norinori**: shade dominoes so each region has two shaded squares, in three sizes
- **LITS**: shade one L, I, T or S tetromino in every region, 6×6 to 10×10
- **Kurodoko**: shade squares so each number sees exactly that many white squares, in three sizes
- **Suguru (Tectonic)**: fill each region with 1 to its size, same numbers never touching, in 6×6, 7×7 and 8×8
- **Tháp Hà Nội**: Tower of Hanoi
- **Tìm Chữ**: word search in English or Vietnamese
- **Tính Nhẩm**: mental maths practice
- **Chess**: play the computer (Easy, Medium or Hard) or a friend on the same device
- **Chinese Chess (Xiangqi)**: play the computer or a friend
- **Ô Ăn Quan**: Vietnamese Mandarin Square Capturing, against the computer or a friend
- **Minesweeper**: Easy, Medium and Hard boards, with Dig and Flag modes for touch screens
- **2048**
- **Tam Cúc**: the Northern Vietnamese card game with 32 Tướng–Sĩ–Tượng–Xe–Pháo–Mã–Tốt cards, against three computer players
- **Ba Cây**: three-card game against the dealer, with two computer players at the table
- **Mậu Binh**: arrange 13 cards into three hands, with an automatic arranger and three computer opponents
- **Xóc Đĩa**: the four-coin betting game (Chẵn/Lẻ and the 4–3 bets)
- **Đột Phá**: Breakthrough, against the computer or a friend
- **Xúc Xắc**: a five-dice scoring game, solo, against the computer or with a friend
- **Kim Tự Tháp**: Pyramid solitaire
- **Nối Đảo**: Bridges, connect the islands, in three sizes
- **Hoa Dung Đạo**: Klotski, slide Tào Tháo out of the board; 13 levels including the classic Hoành Đao Lập Mã, each with its fewest number of moves, and a Hint that works out the best next move
- **Hitori**: shade the repeated numbers, 5×5 to 8×8, each puzzle with one answer
- **Shikaku**: cut the grid into rectangles, 6×6 to 10×10, each puzzle with one answer
- **Hex**: join your two edges, on 7×7, 9×9 or 11×11 boards, against the computer (three levels) or a friend
- **Tính 24**: make 24 from four numbers with + − × ÷, three levels, every hand solvable
- **Nurikabe**, **Fillomino** and **Kakuro**: Japanese logic puzzles, each with exactly one solution
- **Heyawake**: shade squares so each numbered room has its count, black squares never touch, white stays joined and no white line spans three rooms
- **Ripple Effect**, **Numberlink** and **Masyu**: Japanese logic puzzles (6×6 to 10×10, 5×5 to 9×9 and 6×6 to 10×10), each with exactly one solution
- **Tents**, **Mosaic** (Fill-a-Pix) and **Aquarium**: logic puzzles in 6×6, 8×8 and 10×10, each with exactly one solution
- **Hasami Shogi**: Japanese "sandwich chess" on a 9×9 board (rook moves, sandwich and corner captures; win by capturing all or leading by 3), against the computer or a friend
- **Hành Trình**: a turn-based adventure on a brick-game grid; walk through nine areas of woods, river, marsh and hills to bring three seeds home

It's plain HTML, CSS and ES5 JavaScript with no build step and no external requests (except the news board, below). Boards are HTML tables, not canvas, so they work in the Kindle's basic browser. The pages are made for e-ink: only black, white and one light grey (always under black text), buttons at least 44 px, no animations or transitions, and no tap highlight flashes. Hành Trình uses the same three shades and gives each tile its own shape, so the map stays easy to read. Ô Ăn Quan sows step by step by default, with a hand dropping one stone per cell; Instant is an option for fewer screen redraws. Games save in `localStorage`, and chess and Chinese chess show a move log.

## Daily puzzle

`caudongay.html` gives one puzzle a day, taking turns through 25 of the logic puzzles above (easy on Monday and Tuesday, medium from Wednesday to Friday, hard at the weekend). It counts the days in a row you solved the puzzle on its own day and has a calendar for replaying earlier days. The date picks the game and seeds its generator (`daily.js`), so every device gets the same puzzle, it works offline, and it changes at midnight in Vietnam (UTC+7). The streak and the boards are kept in `localStorage`, separate from the free-play games. To add a puzzle page to the rotation: load `daily.js` right after `common.js`, call `KG.solved()` when the puzzle is solved, and add a line to `KD.GAMES`; keep the list length off multiples of 7.

## News board

`bangtin.html` (**Bảng tin**) shows today's lunar date and the days left to Tết (worked out on the device by `amlich.js`, so they show offline too), then gold, exchange rates, Vietnamese stocks and air quality on one page, read from the emailer bots' public files. It gives the time of every figure and says when data is old, missing or offline. It is the only page that reads from another site (`raw.githubusercontent.com`). The page is saved for offline use but its data is not: with no connection it shows the last figures it read, marked as saved. Do not add the data files to `sw.js` or `offline.appcache`.

## Classic books

`sach.html` (**Sách cổ**) is a small library of classic Vietnamese verse to read offline: *Lục Vân Tiên* (Nguyễn Đình Chiểu, 2082 lines), *Chinh phụ ngâm* (the Nôm version traditionally credited to Đoàn Thị Điểm, 412 lines) and *Cung oán ngâm khúc* (Nguyễn Gia Thiều, 356 lines), with a link to the separate [Truyện Kiều](https://tuongphanbase.github.io/truyenkieu/) site rather than a copy. Each book has its own page (`sach-lvt.html`, `sach-cpn.html`, `sach-coan.html`) run by `sachdoc.js`: one screenful of verses per page, six-syllable lines indented, line numbers every five lines, page turns by button, by tapping the left or right of the text or by the arrow keys, a text size choice, and a "go to line" box. The place you stopped and the text size are kept in `localStorage` (`kg-sach-<id>`, `kg-sach-co`), so a book opens where you left it.

The library also has *Đại Việt sử ký toàn thư*, Bản kỷ volumes 1 to 3 (968 to 1138), on `sach-dvsk.html`: the Vietnamese translation only, taken from the repo [dai-viet-su-ky-toan-thu](https://github.com/tuongphanbase/dai-viet-su-ky-toan-thu), where Claude Duet translated it from the Chinese text and nobody with the expertise has checked it yet (the page says so). It is prose, so `sachdoc.js` has a prose mode: paragraphs fill the page, long ones are cut at sentence ends into pieces of at most 300 characters, a year heading is never left at the foot of a page, the place is shown as the year, and the box goes to a year. The three voices look different in black and white: the chronicle in plain text, Lê Văn Hưu's comments with a thick bar on the left, Ngô Sĩ Liên's in a dashed box, each named in bold. To update it from that repo, run `node tools/lay-dai-viet.js path/to/su.js` (it writes `sach/dai-viet-su-ky.txt`), then the two build steps below. The data file is about 460 KB (about 100 KB as sent over the network).

The verse texts are copied from Vietnamese Wikisource (public-domain works of the 18th and 19th centuries; Wikisource's footnotes are not copied) and kept as plain text in `sach/`, one verse per line. After changing a text, run `node tools/build-sach.js` (it rebuilds `sach-*.js`, with every non-ASCII character escaped) and then `node tools/build-offline.js`. `test/sach.test.js` checks the data and the reader.

## Home page

`index.html` sorts the games into nine groups: Vietnamese games, board games for two, solitaire cards, number puzzles, shading puzzles, lines and regions, sliding and classic puzzles, words and numbers, and adventure. An "every day" block at the top opens the daily puzzle and the news board, and a books block under it opens the classic books. A contents list jumps to each group, and each group has a link back to it. When JavaScript runs, a find box above the contents filters the games by name as you type; it ignores Vietnamese accents, so `co tuong` finds Cờ Tướng and `bai` finds the card games. Without JavaScript the box stays hidden and the groups still work.

When you add a game, add its card to the right group in `index.html`, raise that group's count in the contents list and the total in the subtitle, then run `node tools/build-offline.js`; `test/index.test.js` fails until every game page is listed exactly once.

## Offline play

Open the home page once with Wi-Fi on and wait until its top line says **Offline: ready**, then bookmark it. After that every game opens with no connection, and your saved games stay as they are.

- Newer browsers (including the newer Chromium-based Kindle browser) keep the files with a service worker, `sw.js`.
- Older WebKit browsers (the older Kindle Experimental Browser) use the HTML application cache, `offline.appcache`, named in each page's `<html manifest>`. Browsers that have dropped it ignore it.
- `offline.js`, loaded at the end of every page, starts whichever one the browser has and shows the state on the home page. A new version is picked up on the next visit with a connection; game pages never reload by themselves.

**After adding or changing any page, script or style sheet, run `node tools/build-offline.js`.** It adds the manifest and `offline.js` to new pages, gives every local script and style sheet a page loads a `?v=` number taken from that file's contents (so a browser never runs an old copy it kept after an update), and rewrites the file list and version in `offline.appcache` and `sw.js`. `test/offline.test.js` fails until it has been run.

## Design rules (please keep)

- **Ô Ăn Quan must look like the real game.** Do not put numbers or counts on the board: every stone is drawn as a
  pebble lying in its cell, and the Quan is one big stone. In Step by step (the default) a clearly drawn hand
  carries the stones in its palm and drops them one per cell.
- **E-ink first.** Only black, white and one light grey (#bbb, always under black text), on every page including Hành Trình. No gradients, animations or
  transitions, and buttons at least 44 px.

## Put it online (GitHub Pages)

1. Open **Settings → Pages** in the repository, choose **Deploy from a branch**, then pick `main` and `/ (root)`.
2. Open `https://<your-username>.github.io/kindle/` in the Kindle browser and bookmark it.

## Run locally

Open `index.html` in a browser, or run `python3 -m http.server` and visit `http://localhost:8000`.

## Tests

The home page, the puzzle banks and the Hasami Shogi rules have tests (Node 18+, no dependencies):

    node --test "test/*.test.js"

`node tools/gen-<name>.js --write` rebuilds the Ripple Effect, Numberlink or Masyu bank.

# Swapshot

**Share the screenshot, not your details.** Swapshot finds the emails, names, keys and numbers in a screenshot and swaps them for believable stand-ins, in the same font, size and color.

### [Open Swapshot](https://devx-rgb-cmd.github.io/swapshot/)

No install and no account. Your picture never leaves your computer.

![A support ticket. A line sweeps across it and the customer's name, email, phone number, card, address and key turn into stand-ins](docs/demo.svg)

## Why not just draw black bars?

Black bars work, and Swapshot can do those too. But a screenshot full of them is hard to follow, and looks bad in a guide, a bug report or a slide. With stand-ins it still reads like a normal screenshot, and the same person keeps the same stand-in everywhere: if Jane Miller becomes Taylor Reed, then `jane.miller@…` becomes `taylor.reed@example.com`.

Blur and pixelation aren't offered, because blurred text can sometimes be worked out again.

## How to use it

1. Paste a screenshot with Ctrl+V (⌘V on a Mac), drop one in, or choose a file.
2. Look over what was swapped. Untick anything you want to keep, and click any word it missed.
3. Drag over a face or a logo to black it out.
4. Copy or save.

## What it finds

| Found | Becomes |
| --- | --- |
| Email addresses | `taylor.reed@example.com` |
| Names | Taylor Reed, Jordan Blake |
| Phone numbers | (202) 555-0103 |
| Card numbers | 4242 4242 4242 4242 |
| API keys, tokens and passwords | The same kind of key with `EXAMPLE` in the middle |
| Public IP addresses | 203.0.113.6 |
| Street addresses, bank and social security numbers, usernames in file paths | Made-up ones in the same shape |

Emails, US phone numbers, IP addresses and card numbers come from ranges set aside for examples and testing, so they don't point at a real person.

## Is it really private?

- The page is a set of plain files. There is no server behind it, no account, no analytics and no cookies.
- A [rule at the top of the page](index.html) makes your browser block connections to any other site. The tests check that it does.
- Once you've used it, it works with the internet turned off. That's a good way to check for yourself.
- The saved picture is a new file. The original details are painted over, not hidden underneath, and location and camera data are left out.

## What it can't do

- **It can miss things, so look before you share.** After swapping, it reads the picture again and tells you if an original is still readable. Spots it couldn't read are outlined in orange.
- It reads English and other text in Latin letters. Names are matched against a list of common first names, so unusual ones may need a click.
- Swapped text looks best on a plain background. On a photo or a strong pattern, use Black out.
- Fonts are matched to the closest one on your computer.

Swapshot is for hiding details, so you can't type your own replacement text.

## Tests

`npm test` needs Node 22 or newer, and Chrome or Edge. It takes pictures of four made-up screens at two sizes, runs them through the real page, and checks that every private detail is covered, that nothing else was changed, that none of the originals can be read afterwards, and that no other site was contacted.

`npm start` runs Swapshot on your own computer. There is no build step.

## Credits

Text reading is done by [Tesseract.js](https://github.com/naptha/tesseract.js). See [THIRD-PARTY.md](THIRD-PARTY.md). Swapshot is under the [MIT license](LICENSE).

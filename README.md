# Timed Typing Test App

A typing speed test built with plain HTML, CSS, and JavaScript.

**Live demo (GitHub Pages):** https://brianfigueroa281.github.io/timed-typing-test/
<!-- Update this link if your repo name is different: https://<username>.github.io/<repo-name>/ -->

## Features

- **Timer:** minutes : seconds : hundredths (`00:00:00`). Starts on the first keystroke and stops on an exact match.
- **Exact text matching:** checks the input against the paragraph after every keystroke.
- **Live border colors:**
  - Grey: waiting to start
  - Blue: typing correctly
  - Orange/Red: typo detected
  - Green: test complete
- **Live WPM:** `(Total Characters / 5) / (Total Seconds / 60)`
- **Error counter:** counts each new mistake during a round.
- **Top 3 scores:** saved with `localStorage`, so they stay after a refresh. Ranked by WPM, so different paragraph lengths are compared fairly.
- **Random paragraphs:** 7 paragraphs. "Start over" always loads a different one.
- **Clean reset lifecycle:** "Start over" stops the interval, empties the error log array and state, clears the screen, then loads a new paragraph, all in one function.
- **Accessibility (ARIA):** live regions announce typos and the final time to screen reader users, `role="timer"` keeps the clock from being read every 10 ms, `aria-invalid` flags typos, the textarea has a label, and focus moves to "Start over" when you finish.
- **Extras:** pasting is blocked, a status message guides the user, the box locks when you finish, and a "Clear scores" button wipes the board.

## How to run

Open `index.html` in a browser. Nothing to install.

## Files

| File         | What it does                                                    |
| :----------- | :-------------------------------------------------------------- |
| `index.html` | Page structure: paragraph, textarea, timer, stats, scoreboard  |
| `style.css`  | Layout, fonts, and the border color states                      |
| `script.js`  | All the logic: timer, matching, WPM, errors, storage, reset     |

## Deploying to GitHub Pages

1. Push these files to a public GitHub repo (`index.html` must be in the root).
2. In the repo, go to **Settings → Pages**.
3. Under **Source**, choose **Deploy from a branch**, then pick `main` and `/ (root)`, then click **Save**.
4. After about a minute your site is live at `https://<username>.github.io/<repo-name>/`.

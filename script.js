/* ==========================================================================
   TIMED TYPING TEST - script.js
   --------------------------------------------------------------------------
   HOW THE APP WORKS (big picture):
   1. A random paragraph is shown on the page.
   2. The moment the user types the first character, a timer starts.
   (Screen reader support: see section 8b. Reset cleanup: see section 14.)
   3. After every keystroke we compare what they typed with the paragraph:
        - matching so far  -> BLUE border
        - typo             -> RED/ORANGE border (and the error counter goes up)
        - perfect match    -> GREEN border, timer stops, score is saved
   4. Words Per Minute (WPM) is updated live while they type.
   5. The top 3 scores are saved in localStorage, so they survive a refresh.
   6. "Start over" resets everything and loads a new random paragraph.
   ========================================================================== */


/* --------------------------------------------------------------------------
   1. GRABBING ELEMENTS FROM THE PAGE (DOM references)
   --------------------------------------------------------------------------
   document.querySelector() finds an element in the HTML using a CSS selector
   (".class" or "#id"). We store them in constants so we only search once.
   -------------------------------------------------------------------------- */
const testWrapper = document.querySelector(".test-wrapper");     // box around the textarea (its border changes color)
const testArea = document.querySelector("#test-area");           // the textarea the user types in
const originTextElement = document.querySelector("#origin-text p"); // the <p> that shows the paragraph to copy
const resetButton = document.querySelector("#reset");            // "Start over" button
const theTimer = document.querySelector(".timer");               // the 00:00:00 display
const wpmDisplay = document.querySelector("#wpm");               // live WPM number
const errorDisplay = document.querySelector("#errors");          // live error count
const statusMessage = document.querySelector("#status-message"); // little message under the textarea
const topScoresList = document.querySelector("#top-scores");     // <ol> where the top 3 scores go
const clearScoresButton = document.querySelector("#clear-scores"); // button to wipe saved scores
const srAnnouncer = document.querySelector("#sr-announcer");     // hidden box that screen readers read out loud (see section 8b)


/* --------------------------------------------------------------------------
   2. THE PARAGRAPHS (Content Randomization)
   --------------------------------------------------------------------------
   An ARRAY is a list of values. Each string below is one paragraph.
   On "Start over" we pick one at random. (Requirement: at least 5.)
   Note: plain keyboard characters only, so every paragraph can be typed exactly.
   -------------------------------------------------------------------------- */
const paragraphs = [
    "The quick brown fox jumps over the lazy dog. This sentence uses every letter of the alphabet, which makes it a classic for testing keyboards.",
    "JavaScript lets a web page react to the user. Every click, scroll, and keystroke can trigger an event that runs a function in the browser.",
    "Practice is the only real shortcut. Typing a little bit every day builds muscle memory, and soon your fingers find the keys without looking.",
    "Local storage lets a website save small pieces of data in the browser. The data stays there even after the page is refreshed or closed.",
    "A good developer reads error messages carefully. Most bugs are just a missing bracket, a typo in a variable name, or a misplaced semicolon.",
    "The ocean covers more than seventy percent of the planet. Scientists believe we have explored less than a quarter of the deep sea floor.",
    "Accuracy matters more than speed at first. Once you stop making mistakes, your speed will climb naturally without you forcing it."
];

// "let" (not "const") because this value changes every time we load a new paragraph.
let originText = "";


/* --------------------------------------------------------------------------
   3. STATE VARIABLES (the app's "memory" while it is running)
   -------------------------------------------------------------------------- */
let timerInterval = null;   // ID returned by setInterval, so we can stop the timer later
let timerRunning = false;   // true while the clock is ticking
let startTime = 0;          // exact moment (in milliseconds) the user started typing
let elapsedMs = 0;          // how many milliseconds have passed since startTime
let errorLog = [];          // ARRAY of every mistake this round, e.g. { position: 12, expected: "o", typed: "p" }
                            // The error counter on screen is simply errorLog.length.
let inErrorState = false;   // true while the typed text currently contains a typo
let testComplete = false;   // true once the user matches the paragraph exactly

// The "key" (name) we save our scores under in localStorage.
const STORAGE_KEY = "typingTestTopScores";

// How many scores to keep on the leaderboard.
const MAX_SCORES = 3;


/* --------------------------------------------------------------------------
   4. HELPER: Add leading zero to numbers 9 or below (purely for aesthetics)
   --------------------------------------------------------------------------
   Example: 5 -> "05", 12 -> "12". So the clock always looks like 01:05:09.
   -------------------------------------------------------------------------- */
function leadingZero(number) {
    if (number <= 9) {
        return "0" + number;
    }
    return String(number);
}


/* --------------------------------------------------------------------------
   5. HELPER: Turn milliseconds into "MM:SS:HH" (minutes:seconds:hundredths)
   --------------------------------------------------------------------------
   Math.floor() rounds DOWN to a whole number.
     - 1 minute    = 60,000 ms
     - 1 second    = 1,000 ms
     - 1 hundredth = 10 ms
   The % (modulo) operator gives the REMAINDER after dividing,
   e.g. 75 seconds % 60 = 15 -> shows "01:15", not "01:75".
   -------------------------------------------------------------------------- */
function formatTime(ms) {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    const hundredths = Math.floor((ms % 1000) / 10);

    return leadingZero(minutes) + ":" + leadingZero(seconds) + ":" + leadingZero(hundredths);
}


/* --------------------------------------------------------------------------
   6. Run a standard minute/second/hundredths timer
   --------------------------------------------------------------------------
   This function runs every 10 milliseconds (set up in startTimer).
   Instead of just adding +1 every tick (which drifts, because browsers don't
   run intervals perfectly on time), we measure the REAL time passed:
       elapsed = now - startTime
   That way the clock is always accurate.
   -------------------------------------------------------------------------- */
function runTimer() {
    elapsedMs = Date.now() - startTime;   // real milliseconds since typing started
    theTimer.textContent = formatTime(elapsedMs);
    updateWPM();                          // keep WPM live while the clock runs
}


/* --------------------------------------------------------------------------
   7. Live WPM (Words Per Minute)
   --------------------------------------------------------------------------
   Standard formula from the project:  (Total Characters / 5) / (Total Seconds / 60)
     - Dividing characters by 5 treats every 5 characters as one "word"
       (so long and short words are counted fairly).
     - Dividing seconds by 60 turns the time into minutes.
   -------------------------------------------------------------------------- */
function calculateWPM(totalCharacters, totalMs) {
    const totalSeconds = totalMs / 1000;

    // Guard: in the first instant, seconds is ~0. Dividing by 0 = Infinity,
    // so we just return 0 until real time has passed.
    if (totalSeconds <= 0) {
        return 0;
    }

    const words = totalCharacters / 5;
    const minutes = totalSeconds / 60;
    return Math.round(words / minutes);
}

function updateWPM() {
    const wpm = calculateWPM(testArea.value.length, elapsedMs);
    wpmDisplay.textContent = wpm;
}


/* --------------------------------------------------------------------------
   8. Visual feedback (border color)
   --------------------------------------------------------------------------
   Instead of writing colors in JavaScript, we add/remove CSS classes.
   The actual colors live in style.css (.is-typing, .is-error, .is-complete).
   This keeps "what it looks like" (CSS) separate from "how it works" (JS).
   No class at all = the default GREY border.
   -------------------------------------------------------------------------- */
function setBorderState(state) {
    // First remove every state class so only one is ever active.
    testWrapper.classList.remove("is-typing", "is-error", "is-complete");

    if (state === "typing") {
        testWrapper.classList.add("is-typing");      // BLUE
    } else if (state === "error") {
        testWrapper.classList.add("is-error");       // ORANGE/RED
    } else if (state === "complete") {
        testWrapper.classList.add("is-complete");    // GREEN
    }
    // state === "neutral" -> no class -> GREY

    // ACCESSIBILITY: color alone means nothing to a blind or color-blind user.
    // aria-invalid="true" tells screen readers the textarea currently has an error.
    testArea.setAttribute("aria-invalid", state === "error" ? "true" : "false");
}


/* --------------------------------------------------------------------------
   8b. ACCESSIBILITY (ARIA live regions)
   --------------------------------------------------------------------------
   A screen reader only reads what the user moves to. If text on the page
   changes somewhere else (like "Done! 00:42:13"), a blind user would never
   know. An ARIA LIVE REGION fixes that: any element with aria-live="polite"
   gets read aloud automatically whenever its text changes.

   We use TWO live regions (both in index.html):
     1. #status-message (visible): announces state changes like
        "Typo!" or "Looking good". "polite" = waits until the screen reader
        finishes its current sentence, so it never interrupts.
     2. #sr-announcer (hidden with the .sr-only class): used for the
        FINAL RESULT. It's invisible on screen but screen readers still read it.

   What we deliberately do NOT make live:
     - The timer: it changes every 10 ms. If it were live, the screen reader
       would try to read "00:00:01, 00:00:02..." nonstop. It has role="timer"
       and aria-live="off" instead.
     - WPM / errors: they change constantly while typing, so they're quiet too.
       The final numbers get announced once, at the end.
   -------------------------------------------------------------------------- */

// Changes the visible status message, but ONLY if the text is different.
// Setting the same text on every keystroke could make screen readers repeat it.
function setStatus(message) {
    if (statusMessage.textContent !== message) {
        statusMessage.textContent = message;
    }
}

// Makes the hidden live region read a message out loud.
// We empty it first, then fill it a moment later. That guarantees the screen
// reader notices a "change" even if the same message is announced twice in a row.
function announce(message) {
    srAnnouncer.textContent = "";
    setTimeout(function () {
        srAnnouncer.textContent = message;
    }, 100);
}


/* --------------------------------------------------------------------------
   9. Match the text entered with the provided text on the page
   --------------------------------------------------------------------------
   Runs on EVERY keystroke. Three possible outcomes:

   a) Exact match of the whole paragraph -> the test is done.
   b) What they typed matches the START of the paragraph -> no typo yet.
      .substring(0, n) cuts out the first n characters of the paragraph.
      Example: paragraph "Hello world", typed "Hel" -> substring(0,3) = "Hel" ✔
   c) Anything else -> there is a typo somewhere.

   ERROR COUNTER LOGIC:
   We log an error each time the user GOES FROM correct -> wrong.
   If they keep typing while already wrong, we don't keep adding errors,
   otherwise one typo could count as 10. Once they backspace and fix it,
   the next new mistake counts again.
   Each mistake is pushed into the errorLog ARRAY as an object, so we know
   WHERE it happened and WHAT they typed. The counter = errorLog.length.
   -------------------------------------------------------------------------- */
function spellCheck() {
    const textEntered = testArea.value;
    const originTextMatch = originText.substring(0, textEntered.length);

    if (textEntered === originText) {
        // (a) FINISHED!
        finishTest();
    } else if (textEntered === originTextMatch) {
        // (b) Correct so far
        inErrorState = false;
        setBorderState(textEntered.length > 0 ? "typing" : "neutral");
        setStatus(textEntered.length > 0 ? "Looking good, keep going!" : "Start typing when you're ready.");
    } else {
        // (c) Typo detected
        if (!inErrorState) {
            // Find the first character that doesn't match.
            let position = 0;
            while (position < textEntered.length && textEntered[position] === originText[position]) {
                position++;
            }

            // .push() adds a new item to the END of the array.
            errorLog.push({
                position: position + 1,                     // +1 so it reads "character 1", not "character 0"
                expected: originText[position] || "(end)",  // what they should have typed
                typed: textEntered[position]                // what they actually typed
            });

            errorDisplay.textContent = errorLog.length;
            inErrorState = true;
        }
        setBorderState("error");
        setStatus("Typo! Backspace and fix it to keep going.");
    }
}


/* --------------------------------------------------------------------------
   10. Start the timer
   --------------------------------------------------------------------------
   Only starts if it isn't already running (otherwise every keystroke would
   start a brand-new timer). setInterval(runTimer, 10) calls runTimer every
   10 ms, and gives back an ID we save so clearInterval() can stop it later.
   -------------------------------------------------------------------------- */
function startTimer() {
    if (!timerRunning && !testComplete && testArea.value.length > 0) {
        timerRunning = true;
        startTime = Date.now();
        timerInterval = setInterval(runTimer, 10);
    }
}

// Stop the clock (used when finishing and when resetting).
function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRunning = false;
}


/* --------------------------------------------------------------------------
   11. Finishing the test
   -------------------------------------------------------------------------- */
function finishTest() {
    stopTimer();
    runTimer();                 // one last update so the final time/WPM are exact
    testComplete = true;
    inErrorState = false;

    setBorderState("complete"); // GREEN
    testArea.disabled = true;   // lock the box so the finished text can't be changed

    const finalWPM = calculateWPM(originText.length, elapsedMs);
    const errorTotal = errorLog.length;
    const errorWord = errorTotal === 1 ? "error" : "errors";
    wpmDisplay.textContent = finalWPM;

    setStatus("Done! " + formatTime(elapsedMs) + " at " + finalWPM + " WPM with " +
        errorTotal + " " + errorWord + ". Hit \"Start over\" to try again.");

    // ACCESSIBILITY: announce the final result in plain words.
    // A screen reader would read "00:42:13" awkwardly, so we spell it out.
    const totalSeconds = (elapsedMs / 1000).toFixed(2);
    announce("Test complete. Your time was " + totalSeconds + " seconds, " +
        finalWPM + " words per minute, with " + errorTotal + " " + errorWord + ".");

    // Move keyboard focus to "Start over", so keyboard and screen reader users
    // can press Enter right away to play again (the textarea is now locked).
    resetButton.focus();

    saveScore({
        timeMs: elapsedMs,
        wpm: finalWPM,
        errors: errorTotal,
        date: new Date().toLocaleDateString()
    });
    renderScores();
}


/* --------------------------------------------------------------------------
   12. DATA PERSISTENCE - localStorage (Top 3 scores)
   --------------------------------------------------------------------------
   localStorage is a small storage box built into the browser. It only stores
   TEXT, so:
     - to SAVE an array/object -> JSON.stringify() turns it into a string
     - to LOAD it back         -> JSON.parse() turns the string back into an array
   Data stays until the user clears it, even after a refresh or closing the tab.

   We use try/catch because localStorage can fail (private browsing, storage
   full, or someone messing with the saved data). If it fails, the app keeps
   working instead of crashing.

   RANKING: scores are ranked by WPM (highest first). Because each paragraph
   is a different length, raw time alone wouldn't be fair: a short paragraph
   would always "win". WPM measures speed no matter the paragraph length.
   If two WPMs tie, the quicker time wins.
   -------------------------------------------------------------------------- */
function getScores() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);   // returns null if nothing saved yet
        const scores = saved ? JSON.parse(saved) : [];
        return Array.isArray(scores) ? scores : [];
    } catch (error) {
        console.warn("Could not read scores from localStorage:", error);
        return [];
    }
}

function saveScore(newScore) {
    const scores = getScores();
    scores.push(newScore);

    // .sort() with a compare function: a negative result puts "a" first.
    // b.wpm - a.wpm sorts highest WPM first; if equal, lowest time first.
    scores.sort(function (a, b) {
        return (b.wpm - a.wpm) || (a.timeMs - b.timeMs);
    });

    // .slice(0, 3) keeps only the first 3 items = the Top 3.
    const topScores = scores.slice(0, MAX_SCORES);

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(topScores));
    } catch (error) {
        console.warn("Could not save score to localStorage:", error);
    }
}

// Builds the <li> items for the leaderboard on the page.
function renderScores() {
    const scores = getScores();
    topScoresList.innerHTML = "";   // clear the old list before rebuilding it

    if (scores.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "empty";
        emptyItem.textContent = "No scores yet. Finish a test to get on the board!";
        topScoresList.appendChild(emptyItem);
        return;
    }

    // forEach runs the function once for every score in the array.
    scores.forEach(function (score) {
        const item = document.createElement("li");
        // textContent (not innerHTML) so saved data can never inject HTML into the page.
        item.textContent = score.wpm + " WPM  |  " + formatTime(score.timeMs) +
            "  |  " + score.errors + " error" + (score.errors === 1 ? "" : "s") +
            "  |  " + score.date;
        topScoresList.appendChild(item);
    });
}

function clearScores() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
        console.warn("Could not clear scores:", error);
    }
    renderScores();
}


/* --------------------------------------------------------------------------
   13. Load a random paragraph
   --------------------------------------------------------------------------
   Math.random() gives a decimal between 0 and 1 (like 0.73).
   Multiply by the array length and Math.floor() it -> a valid index (0 to 6).
   The do...while loop re-rolls if we picked the same paragraph as last time,
   so "Start over" always shows something new.
   -------------------------------------------------------------------------- */
function loadRandomParagraph() {
    let newText;
    do {
        const randomIndex = Math.floor(Math.random() * paragraphs.length);
        newText = paragraphs[randomIndex];
    } while (newText === originText && paragraphs.length > 1);

    originText = newText;
    // textContent puts the text in as plain text (safer and exact, unlike innerHTML,
    // which would turn characters like "&" into "&amp;" and break the match).
    originTextElement.textContent = originText;
}


/* --------------------------------------------------------------------------
   14. RESET LIFECYCLE (the "cleanup" process)
   --------------------------------------------------------------------------
   When "Start over" is clicked, ALL of these happen in one function call,
   so the app can never end up half-reset (e.g. old timer still running
   with new text on screen). The order matters:

   STEP 1 - STOP THE CLOCK FIRST: clearInterval()
       setInterval keeps calling runTimer every 10 ms FOREVER until we stop it.
       If we forgot this, the old timer would keep running in the background,
       and starting a new test would create a SECOND timer on top of it
       (the clock would run double speed). So it goes first.

   STEP 2 - CLEAR THE DATA (state variables + the errorLog array)
       errorLog = [] replaces the old array with a brand-new empty one.
       All the mistakes from last round are gone, so the count starts at 0.
       The numbers and true/false flags go back to their starting values.

   STEP 3 - CLEAR WHAT THE USER SEES (the DOM)
       Empty the textarea, unlock it, set the clock to 00:00:00, zero the
       stats, and remove the color classes (back to GREY).

   STEP 4 - LOAD FRESH CONTENT
       Pick a new random paragraph and put the cursor back in the textarea.

   Note: saved top scores in localStorage are NOT touched. Resetting a round
   should never erase your high scores (that's what "Clear scores" is for).
   -------------------------------------------------------------------------- */
function reset() {
    // STEP 1: stop the interval
    stopTimer();             // clearInterval(timerInterval) + timerRunning = false

    // STEP 2: clear the data / state
    startTime = 0;
    elapsedMs = 0;
    errorLog = [];           // wipe the array of mistakes
    inErrorState = false;
    testComplete = false;

    // STEP 3: clear the screen
    testArea.value = "";
    testArea.disabled = false;
    theTimer.textContent = "00:00:00";
    wpmDisplay.textContent = "0";
    errorDisplay.textContent = "0";
    setBorderState("neutral");   // back to GREY (also sets aria-invalid="false")
    setStatus("Start typing when you're ready.");
    srAnnouncer.textContent = "";

    // STEP 4: fresh content
    loadRandomParagraph();
    testArea.focus();            // cursor back in the box so they can type right away
    announce("New paragraph loaded. Start typing when you're ready.");
}


/* --------------------------------------------------------------------------
   15. Event listeners for keyboard input and the reset button
   --------------------------------------------------------------------------
   addEventListener("event", function) = "when this happens, run this function".

   We use the "input" event on the textarea. It fires every time the text
   changes (typing, backspace, delete). It's the modern replacement for
   "keypress", which is deprecated and doesn't fire for Backspace.
     - startTimer runs first (it ignores calls once the timer is running)
     - spellCheck then compares the text
   -------------------------------------------------------------------------- */
testArea.addEventListener("input", startTimer);
testArea.addEventListener("input", spellCheck);

// Block pasting, so nobody can cheat by copying the paragraph in.
testArea.addEventListener("paste", function (event) {
    event.preventDefault();
    setStatus("No pasting! You have to type it out.");
});

resetButton.addEventListener("click", reset);
clearScoresButton.addEventListener("click", clearScores);


/* --------------------------------------------------------------------------
   16. Run once when the page loads
   -------------------------------------------------------------------------- */
loadRandomParagraph();   // show a random paragraph right away
renderScores();          // show any scores saved from earlier visits

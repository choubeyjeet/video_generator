
import { chromium } from "playwright";

let activeSession = null;
let startingSession = false;
let lastSessionError = null;

export async function getBrowserTestStatus() {
  if (!activeSession) {
    return {
      active: false,
      error: lastSessionError,
    };
  }

  return {
    active: true,
    url: activeSession.url,
    startedAt: activeSession.startedAt,
    closesAt: activeSession.closesAt,
    durationSeconds: activeSession.durationSeconds,
    repeatCount: activeSession.repeatCount,
    currentIteration: activeSession.currentIteration,
  };
}

// Close the current Chrome process completely
async function closeCurrentBrowser(session) {
  if (!session) return;

  clearTimeout(session.timer);
  session.timer = null;

  const browser = session.browser;

  session.browser = null;
  session.page = null;

  if (browser) {
    await browser.close().catch((error) => {
      console.error("Browser close error:", error.message);
    });
  }
}

// Click YouTube play button if present
async function playYouTubeVideo(page) {
  try {
    console.log("Checking YouTube player...");

    // Wait for player to become available
    await page.waitForSelector(
      ".html5-video-player",
      { state: "visible", timeout: 20000 }
    );

    // Check for an already playing video
    const video = page.locator("video").first();

    const videoExists = await video.count();

    if (videoExists) {
      const isPlaying = await video.evaluate(
        (element) => !element.paused && !element.ended
      );

      if (isPlaying) {
        console.log("Video is already playing");
        return true;
      }
    }

    const playButton = page.locator(
      "button.ytp-large-play-button"
    );

    await playButton.waitFor({
      state: "visible",
      timeout: 15000,
    });

    await playButton.scrollIntoViewIfNeeded();

    await playButton.click({
      timeout: 10000,
    });

    console.log("YouTube play button clicked");

    // Verify playback
    await page.waitForFunction(
      () => {
        const video = document.querySelector("video");
        return video && !video.paused && !video.ended;
      },
      { timeout: 15000 }
    );

    console.log("YouTube video playback started");

    return true;

  } catch (error) {
    console.log(
      "YouTube playback could not be started:",
      error.message
    );

    return false;
  }
}

// Launch a completely fresh Chrome session
async function openIteration(session) {
  if (activeSession !== session || session.cancelled) return;

  try {
    console.log(
      `Starting iteration ${session.currentIteration + 1}/${session.repeatCount}`
    );

    // Launch fresh Chrome process
    const browser = await chromium.launch({
      headless: false,
      channel: "chrome",
      args: [
        "--no-first-run",
        "--no-default-browser-check",
      ],
    });

    if (activeSession !== session || session.cancelled) {
      await browser.close().catch(() => {});
      return;
    }

    session.browser = browser;

    // Create a fresh isolated browser context
    const browserContext = await browser.newContext();

    const page = await browserContext.newPage();

    session.page = page;

    // Navigate to URL
    await page.goto(session.url, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    if (activeSession !== session || session.cancelled) {
      await closeCurrentBrowser(session);
      return;
    }

    // Start YouTube playback if applicable
    if (
      new URL(session.url).hostname === "youtube.com" ||
      new URL(session.url).hostname.endsWith(".youtube.com")
    ) {
      await playYouTubeVideo(page);
    }

    if (activeSession !== session || session.cancelled) {
      await closeCurrentBrowser(session);
      return;
    }

    // Start iteration timer after page and playback attempt
    session.currentIteration += 1;

    session.startedAt = new Date().toISOString();

    session.closesAt = new Date(
      Date.now() + session.durationSeconds * 1000
    ).toISOString();

    console.log(
      `Iteration ${session.currentIteration} started`
    );

    session.timer = setTimeout(() => {
      void advanceSession(session);
    }, session.durationSeconds * 1000);

  } catch (error) {
    session.error = `Could not open this link: ${error.message}`;

    lastSessionError = session.error;

    console.error(session.error);

    await closeCurrentBrowser(session);

    await closeActiveSession(session);
  }
}

// Close current Chrome and start the next iteration
async function advanceSession(session) {
  if (activeSession !== session || session.cancelled) return;

  clearTimeout(session.timer);

  console.log(
    `Closing iteration ${session.currentIteration}`
  );

  // Completely close Chrome
  await closeCurrentBrowser(session);

  if (activeSession !== session || session.cancelled) return;

  // Check whether all iterations are completed
  if (session.currentIteration >= session.repeatCount) {
    console.log("All browser iterations completed");

    activeSession = null;

    return;
  }

  // Launch a completely new Chrome session
  await openIteration(session);
}

// Start browser test
export async function startBrowserTest({
  url,
  durationSeconds,
  repeatCount,
}) {
  if (activeSession || startingSession) {
    throw new Error(
      "A browser test is already running."
    );
  }

  if (!Number.isInteger(durationSeconds) || durationSeconds <= 0) {
    throw new Error("Invalid duration");
  }

  if (!Number.isInteger(repeatCount) || repeatCount <= 0) {
    throw new Error("Invalid repeat count");
  }

  const parsedUrl = new URL(url);

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Only HTTP and HTTPS URLs are supported");
  }

  lastSessionError = null;
  startingSession = true;

  const session = {
    url: parsedUrl.href,
    durationSeconds,
    repeatCount,
    currentIteration: 0,
    startedAt: null,
    closesAt: null,
    browser: null,
    page: null,
    timer: null,
    cancelled: false,
    error: null,
  };

  try {
    activeSession = session;

    await openIteration(session);

    if (session.error) {
      throw new Error(session.error);
    }

    return {
      active: Boolean(activeSession),
      url: session.url,
      startedAt: session.startedAt,
      closesAt: session.closesAt,
      durationSeconds,
      repeatCount,
      currentIteration: session.currentIteration,
    };

  } catch (error) {
    await closeActiveSession(session);
    throw error;

  } finally {
    startingSession = false;
  }
}

// Stop browser test
export async function closeActiveSession(
  expectedSession = activeSession
) {
  if (!expectedSession || activeSession !== expectedSession) {
    return { active: false };
  }

  expectedSession.cancelled = true;

  clearTimeout(expectedSession.timer);

  activeSession = null;

  await closeCurrentBrowser(expectedSession);

  console.log("Browser test stopped");

  return { active: false };
}

export async function stopBrowserTest() {
  return closeActiveSession();
}

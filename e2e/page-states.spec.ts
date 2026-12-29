import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { createDeck, createPod, createPodInvite, createUser, type TestUser } from "./support/supabase-admin";
import { addPlayer, isolateExternalServices, logGame, seatRows, signIn } from "./support/pages";

/**
 * Every main page in both of its states: empty (a brand new account) and
 * filled (a pod with players, decks and games). Each state is checked for
 * the content it must show, and a screenshot is attached at desktop and
 * phone width so the design can be reviewed. See e2e/README.md.
 */

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const;

/** Fails on the error boundary, then attaches a full-page screenshot per viewport. */
async function capture(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    // Let lazy images and layout settle after the resize.
    await page.waitForLoadState("networkidle");
    // Measure once sheets and other entrances have finished moving.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
    );
    // Nothing may push the page wider than the screen. The body hides
    // sideways scroll, so measure the page's own boxes instead.
    // Content inside a horizontal scroller (a tab strip) may run past the
    // edge, and so may content a box clips (a chart redrawing after the
    // resize): the scroller or box is measured itself.
    const overflow = await page.evaluate(() => {
      const inScroller = (el: Element) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const x = getComputedStyle(p).overflowX;
          if (x === "auto" || x === "scroll" || x === "hidden" || x === "clip") return true;
        }
        return false;
      };
      let widest = 0;
      for (const el of document.querySelectorAll("body *")) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.right <= widest || inScroller(el)) continue;
        widest = box.right;
      }
      return Math.round(widest - window.innerWidth);
    });
    expect(overflow, `${name} is wider than the screen at ${viewport.name} width`).toBeLessThanOrEqual(0);
    const path = testInfo.outputPath(`${name}-${viewport.name}.png`);
    await page.screenshot({ path, fullPage: true, animations: "disabled" });
    await testInfo.attach(`${name}-${viewport.name}`, { path, contentType: "image/png" });
  }
  await page.setViewportSize({ width: VIEWPORTS[0].width, height: VIEWPORTS[0].height });
}

async function visit(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test.describe("page states", () => {
  test("signed out", async ({ page }, testInfo) => {
    await isolateExternalServices(page);

    await visit(page, "/");
    await expect(page.getByRole("link", { name: "Make a pod" }).first()).toBeVisible();
    await capture(page, testInfo, "home-signed-out");

    await visit(page, "/login");
    await expect(page.getByRole("button", { name: /Discord/ })).toBeVisible();
    await capture(page, testInfo, "login");

    await visit(page, "/login?mode=signup");
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await capture(page, testInfo, "sign-up");

    await visit(page, "/login?mode=forgot");
    await expect(page.getByRole("button", { name: "Email me a link" })).toBeVisible();
    await capture(page, testInfo, "forgot-password");
  });

  test("profile setup", async ({ page }, testInfo) => {
    const user = await createUser("welcome", { setUp: false });
    await signIn(page, user);
    await expect(page).toHaveURL(/\/welcome/);
    await expect(page.getByLabel("Username")).toHaveValue("");
    await capture(page, testInfo, "welcome-empty");

    await page.getByLabel("Display name").fill(`Mike ${user.username.slice(-8)}`);
    await expect(page.getByText(/ is available\.$/)).toBeVisible();
    await page.getByRole("button", { name: "Edgar Markov" }).click();
    await capture(page, testInfo, "welcome-filled");
  });

  test("empty: a brand new account", async ({ page }, testInfo) => {
    const user = await createUser("empty");
    await signIn(page, user);

    await visit(page, "/");
    await expect(page.getByRole("link", { name: "Make a pod" }).first()).toBeVisible();
    // No rated games yet, so no rating banner
    await expect(page.getByRole("group", { name: "Range" })).toHaveCount(0);
    await capture(page, testInfo, "home-empty");

    await visit(page, "/matches");
    await expect(page.getByText("No games yet").first()).toBeVisible();
    await capture(page, testInfo, "games-empty");

    await visit(page, "/decks");
    await expect(page.getByText("No decks yet").first()).toBeVisible();
    await capture(page, testInfo, "decks-empty");

    await visit(page, "/collections");
    await expect(page.getByRole("link", { name: "Make a pod" }).first()).toBeVisible();
    await capture(page, testInfo, "pods-empty");

    await visit(page, "/notifications");
    await expect(page.getByText(/Nothing new/).first()).toBeVisible();
    await capture(page, testInfo, "notifications-empty");

    await visit(page, "/matches/new");
    await expect(page.getByRole("list", { name: "Players" })).toBeVisible();
    await capture(page, testInfo, "log-game-empty");

    await visit(page, `/player/${user.username}`);
    await capture(page, testInfo, "player-empty");

    // No avatar and no decks
    await visit(page, "/settings/profile");
    await expect(page.getByRole("group", { name: "Avatar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await capture(page, testInfo, "profile-settings-empty");
  });

  test("empty: a pod with no games", async ({ page, browser }, testInfo) => {
    const owner = await createUser("podowner");
    const member = await createUser("podmember");
    const pod = await createPod(owner, [member]);
    await signIn(page, owner);

    await visit(page, `/collections/${pod.id}`);
    await expect(page.getByText("No games yet").first()).toBeVisible();
    await capture(page, testInfo, "pod-empty");

    await visit(page, `/collections/${pod.id}/leaderboard`);
    await capture(page, testInfo, "pod-leaderboard-empty");

    // The pod's invite link, opened by someone outside it: a pod with no guests.
    const token = await createPodInvite(pod.id, owner.id);
    const visitor = await createUser("visitor");
    const visitorPage = await signedInPage(browser, visitor);
    await visit(visitorPage, `/invite/${token}`);
    await expect(visitorPage.getByRole("button", { name: `Join ${pod.name}` })).toBeVisible();
    await expect(visitorPage.getByTestId("invite-guest")).toHaveCount(0);
    await capture(visitorPage, testInfo, "pod-invite-empty");
    await visitorPage.context().close();
  });

  test("filled: Two-Headed Dragon and Pentagram games", async ({ browser }, testInfo) => {
    const owner = await createUser("owner");
    const partner = await createUser("partner");
    await createDeck(owner.id, "Atraxa, Praetors' Voice", "Superfriends");
    await createDeck(partner.id, "Krenko, Mob Boss", "Goblin Horde");
    const pod = await createPod(owner, [partner]);
    const page = await signedInPage(browser, owner);
    const you = { user: owner, deck: "Atraxa", self: true };
    const them = { user: partner, deck: "Krenko" };
    const guest = (name: string) => ({ guest: name, commander: "Edgar Markov" });
    const again = (name: string) => ({ guest: name, fromPod: true });
    const captureForm = async (name: string) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await capture(page, testInfo, name);
    };

    // Together against another pair, and won
    const duel = await logGame(page, [you, them, guest("Jake"), guest("Mia")], 0, {
      pod: pod.name,
      format: "Two-Headed Dragon",
    });
    // On different teams, four teams at the table, and the other team won
    const fourTeams = await logGame(
      page,
      [you, again("Jake"), them, again("Mia"), guest("Ana"), guest("Leo"), guest("Sam"), guest("Zoe")],
      2,
      {
        pod: pod.name,
        format: "Two-Headed Dragon",
        beforeSave: () => captureForm("log-game-two-headed-dragon"),
      },
    );
    // Pentagram neighbours, who tied: both won
    const pentagram = await logGame(page, [you, them, again("Jake"), again("Mia"), again("Ana")], 0, {
      pod: pod.name,
      format: "Pentagram",
      beforeSave: async () => {
        await seatRows(page).nth(1).getByRole("button", { name: / won$/ }).click();
        await expect(page.getByRole("list", { name: "Seating order" }).getByRole("listitem")).toHaveCount(5);
        await captureForm("log-game-pentagram");
      },
    });

    for (const [id, players, name] of [
      [duel, 4, "game-two-headed-dragon"],
      [fourTeams, 8, "game-two-headed-dragon-four-teams"],
      [pentagram, 5, "game-pentagram"],
    ] as const) {
      await visit(page, `/match/${id}`);
      await expect(page.getByRole("list", { name: "Participants" }).getByRole("listitem")).toHaveCount(players);
      await capture(page, testInfo, name);
    }

    await visit(page, "/matches");
    await capture(page, testInfo, "games-team-formats");

    // Teammates once (the pair). As opponents: one loss, and a tie as Pentagram neighbours
    await visit(page, `/player/${partner.username}`);
    const record = (title: string) => page.getByText(title, { exact: true }).locator("../..");
    await expect(record("As teammates")).toContainText("1W");
    await expect(record("As teammates")).toContainText("0L");
    await expect(record("As enemies")).toContainText("0W");
    await expect(record("As enemies")).toContainText("1L");
    await expect(record("As enemies")).toContainText("1T");
    await capture(page, testInfo, "player-comparison-teammates");
    await page.context().close();
  });

  test("filled: a pod with players, decks and games", async ({ browser }, testInfo) => {
    const owner = await createUser("owner");
    const member = await createUser("member");
    const other = await createUser("other");
    await createDeck(owner.id, "Atraxa, Praetors' Voice", "Superfriends", 3);
    await createDeck(owner.id, "Krenko, Mob Boss", "Goblins");
    await createDeck(member.id, "Krenko, Mob Boss", "Goblin Horde", 4);
    await createDeck(other.id, "Edgar Markov", "Vampires");
    const pod = await createPod(owner, [member, other]);

    const ownerPage = await signedInPage(browser, owner);
    const games: string[] = [];
    games.push(
      await logGame(
        ownerPage,
        [
          { user: owner, deck: "Atraxa", self: true },
          { user: member, deck: "Krenko" },
          { user: other, deck: "Edgar" },
          { guest: "Jake", commander: "Edgar Markov" },
        ],
        0,
        { pod: pod.name },
      ),
    );
    games.push(
      await logGame(
        ownerPage,
        [
          { user: owner, deck: "Goblins", self: true },
          { user: member, deck: "Krenko" },
          { guest: "Jake", fromPod: true },
        ],
        1,
        { pod: pod.name },
      ),
    );
    games.push(
      await logGame(
        ownerPage,
        [
          { user: owner, deck: "Atraxa", self: true },
          { user: other, deck: "Edgar" },
          { guest: "Jake", fromPod: true },
          { user: member, deck: "Krenko" },
        ],
        2,
        { pod: pod.name },
      ),
    );

    await visit(ownerPage, "/");
    await expect(ownerPage.getByText(pod.name).first()).toBeVisible();
    // The banner leads with the pod: its rating chart and last results
    await expect(ownerPage.getByRole("group", { name: "Range" })).toBeVisible();
    await expect(ownerPage.getByLabel("Last results, oldest first")).toBeVisible();
    await expect(ownerPage.getByTestId("top-commander").first()).toBeVisible();
    await capture(ownerPage, testInfo, "home-filled");
    // The side column stays in view, all of it, at the end of the page
    await ownerPage.getByText("Privacy policy").scrollIntoViewIfNeeded();
    await expect(ownerPage.getByTestId("top-commander").first()).toBeInViewport({ ratio: 1 });

    await visit(ownerPage, "/matches");
    await expect(ownerPage.getByText("No games yet")).toHaveCount(0);
    await capture(ownerPage, testInfo, "games-filled");

    await visit(ownerPage, "/decks");
    await expect(ownerPage.getByText("Atraxa, Praetors' Voice").first()).toBeVisible();
    await capture(ownerPage, testInfo, "decks-filled");

    await visit(ownerPage, "/collections");
    await expect(ownerPage.getByText(pod.name).first()).toBeVisible();
    await capture(ownerPage, testInfo, "pods-filled");

    await visit(ownerPage, `/collections/${pod.id}`);
    await expect(ownerPage.getByText("1st").first()).toBeVisible();
    await expect(ownerPage.getByText("No games yet")).toHaveCount(0);
    await capture(ownerPage, testInfo, "pod-filled");

    await visit(ownerPage, `/collections/${pod.id}/leaderboard`);
    await expect(ownerPage.getByText("Jake").first()).toBeVisible();
    await capture(ownerPage, testInfo, "pod-leaderboard-filled");

    await visit(ownerPage, `/collections/${pod.id}/members`);
    await capture(ownerPage, testInfo, "pod-members-filled");

    await visit(ownerPage, `/match/${games[0]}`);
    await expect(ownerPage.getByRole("list", { name: "Participants" }).getByRole("listitem")).toHaveCount(4);
    // The pod leads the page and links back to it.
    await expect(ownerPage.getByRole("link", { name: pod.name, exact: true }).first()).toBeVisible();
    await expect(
      ownerPage.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Games" }),
    ).toHaveAttribute("aria-current", "page");
    await capture(ownerPage, testInfo, "game-filled");

    // The pod's invite link, opened by someone outside it, lists the pod's guests.
    const inviteToken = await createPodInvite(pod.id, owner.id);
    const visitor = await createUser("visitor");
    const visitorPage = await signedInPage(browser, visitor);
    await visit(visitorPage, `/invite/${inviteToken}`);
    await expect(visitorPage.getByTestId("invite-guest").filter({ hasText: "Jake" })).toBeVisible();
    await capture(visitorPage, testInfo, "pod-invite-filled");
    await visitorPage.context().close();

    await visit(ownerPage, `/player/${owner.username}`);
    // Color profile counts decks, not games: 1 of the 2 decks runs red
    await expect(ownerPage.getByText("2 decks", { exact: true })).toBeVisible();
    await expect(ownerPage.getByText("L2", { exact: true })).toBeVisible();
    // On desktop the main tabs are in the top bar, with your own profile among them
    const mainTabs = ownerPage.getByRole("navigation", { name: "Main" });
    await expect(mainTabs).toHaveCount(1);
    await expect(mainTabs.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    await capture(ownerPage, testInfo, "player-filled");

    await visit(ownerPage, `/player/${member.username}`);
    await expect(ownerPage.getByText("Rating gap, last 3 games")).toBeVisible();
    await capture(ownerPage, testInfo, "player-compared");

    // The avatar picker offers the commanders from the player's decks first
    await visit(ownerPage, "/settings/profile");
    await ownerPage.getByRole("button", { name: "Search", exact: true }).click();
    const decks = ownerPage.getByRole("region", { name: "Your decks" });
    await expect(decks.getByRole("button")).toHaveCount(2);
    await capture(ownerPage, testInfo, "avatar-picker");
    await decks.getByRole("button", { name: /Krenko/ }).click();
    await ownerPage.getByRole("button", { name: "Save", exact: true }).click();
    await expect(ownerPage.getByRole("status")).toHaveText("Saved");
    await capture(ownerPage, testInfo, "profile-settings-filled");

    await visit(ownerPage, `/matches/new?pod=${pod.id}`);
    await expect(ownerPage.getByRole("list", { name: "Players" }).getByRole("listitem").first()).toBeVisible();
    // Decks and brackets carried over from the last game, one nobody has set, and one picked
    await addPlayer(ownerPage, { user: other });
    await addPlayer(ownerPage, { user: member });
    await addPlayer(ownerPage, { guest: "Jake", fromPod: true });
    await addPlayer(ownerPage, { guest: "Nia" });
    const seats = seatRows(ownerPage);
    await expect(seats.nth(1)).toContainText("Deck, last game");
    await seats.nth(2).getByRole("button", { name: /deck: .*Change$/ }).click();
    await ownerPage.getByRole("option", { name: /Unknown deck/ }).click();
    await seats.nth(2).getByRole("button", { name: /Change bracket$/ }).click();
    await ownerPage.getByRole("dialog", { name: /bracket$/ }).getByRole("button", { name: "High-Power" }).click();
    await expect(seats.nth(3)).toContainText("Bracket, last game");
    await expect(ownerPage.getByText("Bracket not set").locator("..")).toHaveText("Bracket not set Nia");
    await capture(ownerPage, testInfo, "log-game-filled");
    await ownerPage.getByRole("button", { name: /^Add player/ }).click();
    await expect(ownerPage.getByRole("dialog", { name: "Add players" })).toBeVisible();
    await capture(ownerPage, testInfo, "log-game-add-players");
    await ownerPage.context().close();

    // The member was told about each game they were logged in.
    const memberPage = await signedInPage(browser, member);
    await visit(memberPage, "/notifications");
    await expect(memberPage.getByText(/logged a game with you/).first()).toBeVisible();
    await capture(memberPage, testInfo, "notifications-filled");
    await memberPage.context().close();
  });
});

async function signedInPage(browser: import("@playwright/test").Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await signIn(page, user);
  return page;
}

import { expect, type Page } from "@playwright/test";
import type { TestUser } from "./supabase-admin";

/**
 * Stops the browser from reaching services outside the local stack:
 * Scryfall's search answers with a fixed commander list (card images still
 * load from Scryfall unless E2E_FAKE_ART is set), and Sentry's tunnel route is
 * blocked so test runs never report errors to the real Sentry project.
 */
export async function isolateExternalServices(page: Page): Promise<void> {
  await page.route("https://api.scryfall.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("format") === "image") {
      // Real card art by default, so page screenshots show what users see.
      // E2E_FAKE_ART=1 swaps in gradients on machines that can't reach Scryfall.
      if (!process.env.E2E_FAKE_ART) {
        await route.continue();
        return;
      }
      await route.fulfill({ status: 200, contentType: "image/svg+xml", body: fakeArt(url.searchParams.get("exact") ?? "") });
      return;
    }
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    const cards = FAKE_COMMANDERS.filter((name) =>
      query.includes(name.split(",")[0].split(" ")[0].toLowerCase())
    ).map((name, i) => ({
      id: `e2e-card-${i}`,
      name,
      type_line: "Legendary Creature",
      color_identity: ["B"],
    }));
    if (cards.length === 0) {
      await route.fulfill({ status: 404, json: { object: "error" } });
      return;
    }
    await route.fulfill({
      status: 200,
      json: { object: "list", total_cards: cards.length, has_more: false, data: cards },
    });
  });
  await page.route("**/monitoring**", (route) => route.abort());
}

/** A stand-in for Scryfall card art: a gradient picked from the card name. */
function fakeArt(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457" viewBox="0 0 626 457">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue} 55% 42%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 45% 18%)"/>
</linearGradient></defs><rect width="626" height="457" fill="url(#g)"/>
<circle cx="440" cy="170" r="120" fill="hsl(${(hue + 30) % 360} 60% 60% / 0.35)"/></svg>`;
}

export const FAKE_COMMANDERS = ["Edgar Markov", "Krenko, Mob Boss", "Atraxa, Praetors' Voice"];

export async function signIn(page: Page, user: TestUser): Promise<void> {
  await isolateExternalServices(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/**
 * A guest seat. `fromPod` picks the guest from the pod's player list (their
 * usual commander comes with them) instead of typing a new guest.
 */
export type GuestSlot = { guest: string; commander?: string; fromPod?: boolean; bracket?: string };
/** A player with an account. Without `deck`, their deck stays unknown and they pick it when they confirm. */
export type PlayerSlot = { user: TestUser; deck?: string; self?: boolean; bracket?: string };

/**
 * Logs a game through the real form (Free For All unless `format` names
 * another) and returns the new match id. `players` fill the seats in order; `winner` is the index of the seat that won.
 * The form seats the logger first, so a `self` player must come first.
 * In team formats seats fill teams in order, and the winner's whole team wins.
 * `beforeSave` runs with the form filled in.
 * `pod` picks the pod by name; without it the form's own default stays.
 */
export async function logGame(
  page: Page,
  players: Array<PlayerSlot | GuestSlot>,
  winner: number,
  options: { pod?: string; format?: string; beforeSave?: () => Promise<void> } = {}
): Promise<string> {
  await page.goto("/matches/new");
  if (options.pod) {
    await page.getByRole("button", { name: /^Pod: .*Change pod$/ }).click();
    await page.getByRole("dialog", { name: "Pod" }).getByRole("button", { name: options.pod, exact: true }).click();
  }
  await chooseFormat(page, options.format ?? "Free For All");

  const rows = seatRows(page);
  const selfIndex = players.findIndex((p) => "user" in p && p.self);
  if (selfIndex > 0) throw new Error("The logger is always seated first; put the self player first.");
  if (selfIndex === -1) {
    // The form seats the logger by default; take them out.
    await rows.first().getByRole("button", { name: /^Remove / }).click();
  }

  for (const [index, player] of players.entries()) {
    if (!("user" in player && player.self)) {
      await addPlayer(page, player);
    }
    const row = rows.nth(index);
    if ("user" in player && player.deck) {
      await row.getByRole("button", { name: /^Pick (your|.+'s) commander$/ }).click();
      await page.getByRole("listbox").getByRole("option", { name: new RegExp(escapeRegExp(player.deck)) }).click();
    } else if ("guest" in player && player.commander && !player.fromPod) {
      await row.getByRole("button", { name: /^Pick (your|.+'s) commander$/ }).click();
      const picker = page.getByRole("dialog").filter({ has: page.getByLabel("Search commanders") });
      await picker.getByLabel("Search commanders").fill(player.commander);
      await picker
        .getByRole("button", { name: new RegExp(`^${escapeRegExp(player.commander)}`) })
        .first()
        .click();
    }
    // A seat without a deck starts at a default bracket until one is picked
    if (player.bracket) {
      await row.getByRole("button", { name: /Change bracket$/ }).click();
      await page.getByRole("dialog", { name: /bracket$/ }).getByRole("button", { name: player.bracket }).click();
      await expect(row.getByRole("button", { name: /Change bracket$/ })).toContainText(player.bracket);
    }
  }

  await rows.nth(winner).getByRole("button", { name: / won$/ }).click();
  await options.beforeSave?.();
  await page.locator("form").getByRole("button", { name: "Log game", exact: true }).click();
  await expect(page).toHaveURL(/\/match\/[0-9a-f-]{36}$/);
  return page.url().split("/match/")[1];
}

/** Opens the format sheet and picks a format, unless it is already picked. */
async function chooseFormat(page: Page, name: string): Promise<void> {
  const pill = page.getByRole("button", { name: /^Format: / });
  if ((await pill.getAttribute("aria-label"))?.includes(`Format: ${name}.`)) return;
  await pill.click();
  await page.getByRole("dialog", { name: "Format" }).getByRole("button", { name: new RegExp(`^${escapeRegExp(name)}`) }).click();
}

/** Adds one player from the Add players sheet. */
export async function addPlayer(page: Page, player: PlayerSlot | GuestSlot): Promise<void> {
  await openAddPlayers(page);
  const sheet = page.getByRole("dialog", { name: "Add players" });
  if ("guest" in player) {
    await sheet.getByLabel("Search players").fill(player.guest);
    if (player.fromPod) {
      await addPlayersList(page).getByRole("checkbox", { name: new RegExp(escapeRegExp(player.guest)) }).click();
    } else {
      await sheet.getByRole("button", { name: `Add “${player.guest}” as a guest` }).click();
    }
  } else {
    await sheet.getByLabel("Search players").fill(player.user.username);
    await addPlayersList(page)
      .getByRole("checkbox", { name: new RegExp(escapeRegExp(player.user.username)) })
      .first()
      .click();
  }
  await sheet.getByRole("button", { name: "Add 1 player", exact: true }).click();
  await expect(sheet).toBeHidden();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The seats on the log screen, in order. */
export function seatRows(page: Page) {
  return page.getByRole("list", { name: "Players" }).getByRole("listitem").filter({
    has: page.getByRole("button", { name: / won$/ }),
  });
}

/** Opens the Add players sheet on the log screen. */
export async function openAddPlayers(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Add player/ }).click();
  await expect(page.getByRole("dialog", { name: "Add players" })).toBeVisible();
}

/** The people listed in the Add players sheet. */
export function addPlayersList(page: Page) {
  return page.getByRole("list", { name: "Players to add" });
}

/** The participant rows on a match page. */
export function participantList(page: Page) {
  return page.getByRole("list", { name: "Participants" });
}

export function participantRow(page: Page, name: string) {
  return participantList(page).getByRole("listitem").filter({ hasText: name });
}

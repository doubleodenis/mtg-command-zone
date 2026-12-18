import { expect, type Page } from "@playwright/test";
import type { TestUser } from "./supabase-admin";

/**
 * Stops the browser from reaching services outside the local stack:
 * Scryfall answers with a fixed commander list, and Sentry's tunnel route is
 * blocked so test runs never report errors to the real Sentry project.
 */
export async function isolateExternalServices(page: Page): Promise<void> {
  await page.route("https://api.scryfall.com/**", async (route) => {
    const url = new URL(route.request().url());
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
export type GuestSlot = { guest: string; commander?: string; fromPod?: boolean };
export type PlayerSlot = { user: TestUser; deck: string; self?: boolean };

/**
 * Logs a Free For All game through the real form and returns the new match id.
 * `players` fill the seats in order; `winner` is the index of the seat that won.
 * The form seats the logger first, so a `self` player must come first.
 * `pod` picks the pod by name; without it the form's own default stays.
 */
export async function logFreeForAllMatch(
  page: Page,
  players: Array<PlayerSlot | GuestSlot>,
  winner: number,
  options: { pod?: string } = {}
): Promise<string> {
  await page.goto("/matches/new");
  if (options.pod) {
    await page.getByLabel("Pod").selectOption({ label: options.pod });
  }
  await chooseFormat(page, "Free For All");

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
    if ("user" in player) {
      await row.getByRole("button", { name: /^Pick .*commander$/ }).click();
      await page.getByRole("option", { name: new RegExp(escapeRegExp(player.deck)) }).click();
    } else if (player.commander && !player.fromPod) {
      await row.getByRole("button", { name: /^Pick .*commander$/ }).click();
      await page.getByLabel("Search commanders").fill(player.commander);
      await page
        .getByRole("button", { name: new RegExp(`^${escapeRegExp(player.commander)}`) })
        .first()
        .click();
    }
  }

  await rows.nth(winner).getByRole("button", { name: / won$/ }).click();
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
async function addPlayer(page: Page, player: PlayerSlot | GuestSlot): Promise<void> {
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

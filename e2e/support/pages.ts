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
  await page.getByPlaceholder("Email").fill(user.email);
  await page.getByPlaceholder("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/**
 * A guest seat. `fromPod` taps the guest in the pod's player list (their
 * usual commander comes with them) instead of typing a new guest.
 */
export type GuestSlot = { guest: string; commander?: string; fromPod?: boolean };
export type PlayerSlot = { user: TestUser; deck: string; self?: boolean };

/**
 * Logs a Free For All match through the real form and returns the new match id.
 * `players` fill the slots in order; `winner` is the slot index that won.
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
  await page.getByRole("button", { name: "Free For All" }).click();

  // The form opens with the format's minimum slots; add more if needed.
  const slotInputs = () => page.getByPlaceholder("Search players or add guest...");
  for (let i = await slotInputs().count(); i < players.length; i++) {
    await page.getByRole("button", { name: "+", exact: true }).click();
  }

  for (const player of players) {
    if ("guest" in player && player.fromPod) {
      // Fills the first empty seat with the guest and their usual commander.
      await podPlayerList(page).getByRole("button", { name: new RegExp(escapeRegExp(player.guest)) }).click();
      continue;
    }
    const input = slotInputs().first();
    await input.click();
    if ("guest" in player) {
      await page.getByRole("button", { name: /Add as Guest/ }).click();
      const nameInputs = page.getByPlaceholder("Guest name");
      await nameInputs.last().fill(player.guest);
      if (player.commander) {
        await page.getByPlaceholder("Search commander...").last().fill(player.commander);
        await page.getByRole("button", { name: player.commander, exact: true }).click();
      }
    } else if (player.self) {
      await page.getByRole("button", { name: /Add yourself/ }).click();
      await chooseDeck(page, player.deck);
    } else {
      await input.fill(player.user.username);
      await page
        .getByRole("button", { name: new RegExp(`@${player.user.username}`) })
        .first()
        .click();
      await chooseDeck(page, player.deck);
    }
  }

  await page.getByTitle("Mark as winner").nth(winner).click();
  await page.getByRole("button", { name: "Create Match" }).click();
  await expect(page).toHaveURL(/\/match\/[0-9a-f-]{36}$/);
  return page.url().split("/match/")[1];
}

async function chooseDeck(page: Page, commander: string): Promise<void> {
  // Each registered slot gets its own deck picker; the newest one is last.
  await page.getByRole("button", { name: "Select commander..." }).last().click();
  await page.getByRole("option", { name: new RegExp(escapeRegExp(commander)) }).click();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The "Add Players" sidebar on the log screen. */
export function podPlayerList(page: Page) {
  return page.getByRole("region", { name: "Add players" });
}

/** The participant rows on a match page. */
export function participantList(page: Page) {
  return page.getByRole("list", { name: "Participants" });
}

export function participantRow(page: Page, name: string) {
  return participantList(page).getByRole("listitem").filter({ hasText: name });
}

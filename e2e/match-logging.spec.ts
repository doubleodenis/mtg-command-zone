import { expect, test } from "@playwright/test";
import { createDeck, createUser, makeFriends } from "./support/supabase-admin";
import { logFreeForAllMatch, participantList, participantRow, signIn } from "./support/pages";

test.describe("logging and confirming a match", () => {
  test("logger logs a match with a friend, another player, a guest and a winner; the other player confirms from the bell", async ({
    browser,
  }) => {
    const logger = await createUser("logger");
    const friend = await createUser("friend");
    const other = await createUser("other");
    await createDeck(logger.id, "Atraxa, Praetors' Voice", "Superfriends");
    await createDeck(friend.id, "Krenko, Mob Boss", "Goblin Horde");
    await createDeck(other.id, "Edgar Markov", "Vampires");
    await makeFriends(logger, friend);

    // --- Logger logs the match ---
    const loggerContext = await browser.newContext();
    const loggerPage = await loggerContext.newPage();
    await signIn(loggerPage, logger);

    const matchId = await logFreeForAllMatch(
      loggerPage,
      [
        { user: logger, deck: "Atraxa", self: true },
        { user: friend, deck: "Krenko" },
        { user: other, deck: "Edgar" },
        { guest: "Jake", commander: "Edgar Markov" },
      ],
      0
    );

    await expect(participantList(loggerPage).getByRole("listitem")).toHaveCount(4);
    // The guest's commander picked at logging time is saved and shown.
    await expect(participantRow(loggerPage, "Jake")).toContainText("Edgar Markov");
    await expect(participantRow(loggerPage, logger.username)).toContainText("Winner");
    await expect(participantRow(loggerPage, logger.username)).toContainText("Confirmed");
    // Today a friend of the logger is confirmed automatically.
    await expect(participantRow(loggerPage, friend.username)).toContainText("Confirmed");
    await expect(participantRow(loggerPage, other.username)).not.toContainText("Confirmed");
    await loggerContext.close();

    // --- The other player sees the bell, opens the match from it and confirms ---
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await signIn(otherPage, other);
    await otherPage.goto("/");

    const bell = otherPage.getByRole("button", { name: /^Notifications \(\d+ new\)$/ });
    await expect(bell).toBeVisible();
    await bell.click();
    const pending = otherPage.getByText(
      `${logger.username} logged a match that needs your confirmation`
    );
    await expect(pending).toBeVisible();
    await pending.click();
    await expect(otherPage).toHaveURL(new RegExp(`/match/${matchId}$`));

    const otherRow = participantRow(otherPage, other.username);
    await otherRow.getByRole("button", { name: "Update Deck & Confirm" }).click();
    await otherPage.getByRole("button", { name: /Vampires/ }).click();
    await otherPage.getByRole("button", { name: "Confirm & Update" }).click();
    await expect(otherPage.getByRole("button", { name: "Confirm & Update" })).toHaveCount(0);

    // Known issue: the page sometimes keeps showing the old state after
    // confirming until it is reloaded, so check what was saved after a reload.
    await otherPage.reload();
    await expect(otherRow).toContainText("Confirmed");
    await expect(otherRow.getByRole("button", { name: "Update Deck", exact: true })).toBeVisible();
    await otherContext.close();
  });
});

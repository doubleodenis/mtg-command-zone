import { expect, test } from "@playwright/test";
import { createDeck, createPod, createUser } from "./support/supabase-admin";
import {
  logGame,
  participantList,
  participantRow,
  signIn,
} from "./support/pages";
import type { Page } from "@playwright/test";

/** A guest's row on the leaderboard: guests have no profile link. */
function guestRow(page: Page, name: string) {
  return page
    .locator("main div")
    .filter({ hasText: name })
    .filter({ hasText: "Guest" })
    .last();
}

test.describe("logging and confirming a game", () => {
  test("in a pod that doesn't ask for confirmation, every player counts at once and the pod leaderboard rates everyone, guests included", async ({
    browser,
  }) => {
    const logger = await createUser("logger");
    const member = await createUser("member");
    const other = await createUser("other");
    await createDeck(logger.id, "Atraxa, Praetors' Voice", "Superfriends");
    await createDeck(member.id, "Krenko, Mob Boss", "Goblin Horde");
    await createDeck(other.id, "Edgar Markov", "Vampires");
    const pod = await createPod(logger, [member, other]);

    const loggerContext = await browser.newContext();
    const loggerPage = await loggerContext.newPage();
    await signIn(loggerPage, logger);

    await logGame(
      loggerPage,
      [
        { user: logger, deck: "Atraxa", self: true },
        { user: member, deck: "Krenko" },
        { user: other, deck: "Edgar" },
        { guest: "Jake", commander: "Edgar Markov", commanderSearch: "edgar markof", bracket: "High-Power" },
      ],
      0,
      { pod: pod.name },
    );

    await expect(participantList(loggerPage).getByRole("listitem")).toHaveCount(
      4,
    );
    // The guest's commander picked at logging time is saved and shown.
    await expect(participantRow(loggerPage, "Jake")).toContainText(
      "Edgar Markov",
    );
    await expect(participantRow(loggerPage, logger.username)).toContainText(
      "Won",
    );
    // Nobody confirms in this pod, so the game page shows no confirmation state.
    for (const player of [logger, member, other]) {
      await expect(participantRow(loggerPage, player.username)).not.toContainText(
        "Waiting",
      );
    }

    // The pod leaderboard leads with the overall rating, has a tab per
    // format, and ranks the guest like everyone else.
    await loggerPage.goto(`/collections/${pod.id}/leaderboard`);
    const tabs = loggerPage.getByRole("tablist", {
      name: "Leaderboard format",
    });
    await expect(tabs.getByRole("tab", { name: "Overall" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(tabs.getByRole("tab", { name: "FFA" })).toBeVisible();
    for (const player of [logger, member, other]) {
      await expect(
        loggerPage.getByRole("link", { name: new RegExp(player.username) }),
      ).toBeVisible();
    }
    await expect(guestRow(loggerPage, "Jake")).toBeVisible();

    await tabs.getByRole("tab", { name: "FFA" }).click();
    await expect(tabs.getByRole("tab", { name: "FFA" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(guestRow(loggerPage, "Jake")).toBeVisible();
    await loggerContext.close();

    // Nobody was asked to confirm.
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await signIn(otherPage, other);
    await otherPage.goto("/notifications");
    await expect(
      otherPage.getByText(
        `${logger.username} logged a game that needs your confirmation`,
      ),
    ).toHaveCount(0);
    await otherContext.close();
  });

  test("in a pod that asks for confirmation, the other player confirms from the bell", async ({
    browser,
  }) => {
    const logger = await createUser("logger");
    const other = await createUser("other");
    await createDeck(logger.id, "Atraxa, Praetors' Voice", "Superfriends");
    await createDeck(other.id, "Edgar Markov", "Vampires");
    const pod = await createPod(logger, [other], undefined, {
      requireConfirmation: true,
    });

    const loggerContext = await browser.newContext();
    const loggerPage = await loggerContext.newPage();
    await signIn(loggerPage, logger);

    const matchId = await logGame(
      loggerPage,
      [
        { user: logger, deck: "Atraxa", self: true },
        // The logger doesn't know which deck they played; they pick it when they confirm.
        { user: other },
        { guest: "Jake", commander: "Krenko, Mob Boss" },
      ],
      0,
      { pod: pod.name },
    );

    await expect(participantRow(loggerPage, logger.username)).toContainText(
      "Confirmed",
    );
    await expect(participantRow(loggerPage, other.username)).not.toContainText(
      "Confirmed",
    );
    await loggerContext.close();

    // --- The other player sees the bell, opens the match from it and confirms ---
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await signIn(otherPage, other);
    await otherPage.goto("/");

    const bell = otherPage.getByRole("button", {
      name: /^Notifications \(\d+ new\)$/,
    });
    await expect(bell).toBeVisible();
    await bell.click();
    const pending = otherPage.getByText(
      `${logger.username} logged a game that needs your confirmation`,
    );
    await expect(pending).toBeVisible();
    await pending.click();
    await expect(otherPage).toHaveURL(new RegExp(`/match/${matchId}$`));

    const otherRow = participantRow(otherPage, other.username);
    await otherRow
      .getByRole("button", { name: "Update deck and confirm" })
      .click();
    // The deck wasn't known, so confirming asks for it, with a way to make one.
    await expect(otherPage.getByRole("button", { name: "New deck" })).toBeVisible();
    await otherPage.getByRole("button", { name: /Vampires/ }).click();
    await otherPage.getByRole("button", { name: "Confirm & Update" }).click();
    // The button is relabeled while it saves, so wait for the dialog itself to
    // close: reloading before that cancels the save.
    await expect(
      otherPage.getByRole("button", { name: "Cancel" }),
    ).toHaveCount(0);

    // Known issue: the page sometimes keeps showing the old state after
    // confirming until it is reloaded, so check what was saved after a reload.
    await otherPage.reload();
    await expect(otherRow).toContainText("Confirmed");
    await expect(
      otherRow.getByRole("button", { name: "Update deck", exact: true }),
    ).toBeVisible();
    await otherContext.close();
  });
});

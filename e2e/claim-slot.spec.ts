import { expect, test } from "@playwright/test";
import { clientAs, createDeck, createUser } from "./support/supabase-admin";
import { logFreeForAllMatch, participantList, participantRow, signIn } from "./support/pages";

test("claiming a guest slot waits for the logger's approval", async ({ browser }) => {
  const logger = await createUser("claimlogger");
  const claimer = await createUser("claimer");
  await createDeck(logger.id, "Atraxa, Praetors' Voice", "Superfriends");

  const loggerContext = await browser.newContext();
  const loggerPage = await loggerContext.newPage();
  await signIn(loggerPage, logger);
  const matchId = await logFreeForAllMatch(
    loggerPage,
    [
      { user: logger, deck: "Atraxa", self: true },
      { guest: "Sam" },
      { guest: "Riley" },
    ],
    0
  );

  // Writing yourself straight into a guest slot is refused by the database,
  // whatever the app's buttons do.
  const claimerDb = await clientAs(claimer);
  const { data: rileySlot } = await claimerDb
    .from("match_participants")
    .select("id")
    .eq("match_id", matchId)
    .eq("placeholder_name", "Riley")
    .single();
  expect(rileySlot).not.toBeNull();
  const takeover = await claimerDb
    .from("match_participants")
    .update({ user_id: claimer.id, claimed_by: claimer.id, claim_status: "approved" })
    .eq("id", rileySlot!.id)
    .select("id");
  expect(takeover.error ?? (takeover.data?.length === 0 ? "no rows" : null)).not.toBeNull();

  // Someone who wasn't in the game asks for Sam's slot.
  const claimerContext = await browser.newContext();
  const claimerPage = await claimerContext.newPage();
  await signIn(claimerPage, claimer);
  await claimerPage.goto(`/match/${matchId}`);
  await participantRow(claimerPage, "Sam").getByRole("button", { name: "Claim This Slot" }).click();
  await expect(claimerPage.getByText("Claim requested")).toBeVisible();

  // The slot is still a guest slot until the logger says yes.
  await claimerPage.goto(`/match/${matchId}`);
  await expect(participantRow(claimerPage, "Sam")).toContainText("Claim pending");
  await expect(participantList(claimerPage)).not.toContainText(claimer.username);

  // The logger approves it from their notifications.
  await loggerPage.goto("/notifications");
  await expect(
    loggerPage.getByText(`${claimer.username} wants to claim a placeholder slot in your match`)
  ).toBeVisible();
  await loggerPage.getByRole("button", { name: "Approve" }).click();
  await expect(loggerPage.getByRole("button", { name: "Approve" })).toHaveCount(0);

  await claimerPage.goto(`/match/${matchId}`);
  await expect(participantRow(claimerPage, claimer.username)).toBeVisible();
  await expect(participantList(claimerPage)).not.toContainText("Claim pending");

  await loggerContext.close();
  await claimerContext.close();
});

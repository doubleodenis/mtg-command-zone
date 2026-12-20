import { expect, test } from "@playwright/test";
import {
  createDeck,
  createPod,
  createUser,
  uniqueSuffix,
} from "./support/supabase-admin";
import {
  logFreeForAllMatch,
  participantRow,
  addPlayersList,
  openAddPlayers,
  signIn,
} from "./support/pages";

test.describe("guests are pod players, claimed with an invite link", () => {
  test("a guest logged in a pod is offered next time, and claims every match with the invite link once the owner approves", async ({
    browser,
  }) => {
    const owner = await createUser("podowner");
    const member = await createUser("podmember");
    const newcomer = await createUser("newcomer");
    await createDeck(owner.id, "Atraxa, Praetors' Voice", "Superfriends");
    await createDeck(member.id, "Edgar Markov", "Vampires");
    const pod = await createPod(owner, [member]);
    const guestName = `Jake ${uniqueSuffix()}`;

    // --- The owner logs a match in the pod with a new guest ---
    const ownerContext = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const ownerPage = await ownerContext.newPage();
    await signIn(ownerPage, owner);

    const firstMatchId = await logFreeForAllMatch(
      ownerPage,
      [
        { user: owner, deck: "Atraxa", self: true },
        { user: member, deck: "Edgar" },
        { guest: guestName, commander: "Krenko, Mob Boss" },
      ],
      0,
      { pod: pod.name },
    );
    await expect(participantRow(ownerPage, guestName)).toContainText(
      "Krenko, Mob Boss",
    );

    // --- Next time the log screen opens on that pod, and the guest is one tap away ---
    await ownerPage.goto("/matches/new");
    await expect(ownerPage.getByRole("button", { name: `Pod: ${pod.name}. Change pod` })).toBeVisible();
    await openAddPlayers(ownerPage);
    await expect(addPlayersList(ownerPage)).toContainText(member.username);
    await expect(addPlayersList(ownerPage)).toContainText(guestName);
    await ownerPage.keyboard.press("Escape");

    const secondMatchId = await logFreeForAllMatch(
      ownerPage,
      [
        { user: owner, deck: "Atraxa", self: true },
        { guest: guestName, fromPod: true },
        { user: member, deck: "Edgar" },
      ],
      1,
    );
    // The guest's usual commander came with them.
    await expect(participantRow(ownerPage, guestName)).toContainText(
      "Krenko, Mob Boss",
    );

    // --- The owner copies the guest's invite link from the members page ---
    await ownerPage.goto(`/collections/${pod.id}/members`);
    const guestRow = ownerPage
      .getByTestId("pod-guest")
      .filter({ hasText: guestName });
    await guestRow
      .getByRole("button", { name: `Copy invite link for ${guestName}` })
      .click();
    await expect(
      guestRow.getByRole("button", {
        name: `Invite link for ${guestName} copied`,
      }),
    ).toHaveText("Link copied");
    const inviteLink = await ownerPage.evaluate(() =>
      navigator.clipboard.readText(),
    );
    expect(inviteLink).toMatch(/\/join\/[0-9a-f]{64}$/);
    const invitePath = new URL(inviteLink).pathname;

    // --- The newcomer opens the link, sees what they played, and asks to be the guest ---
    const newcomerContext = await browser.newContext();
    const newcomerPage = await newcomerContext.newPage();
    await signIn(newcomerPage, newcomer);
    await newcomerPage.goto(invitePath);
    await expect(
      newcomerPage.getByRole("heading", { name: `Are you ${guestName}?` }),
    ).toBeVisible();
    await expect(newcomerPage.getByText(pod.name).first()).toBeVisible();
    await expect(newcomerPage.getByText("Krenko, Mob Boss")).toBeVisible();
    await newcomerPage
      .getByRole("button", { name: `This is me, ask to be ${guestName}` })
      .click();
    await expect(
      newcomerPage.getByRole("heading", { name: "Waiting for the pod owner" }),
    ).toBeVisible();

    // Nothing moves until the owner approves.
    await newcomerPage.goto(`/match/${firstMatchId}`);
    await expect(participantRow(newcomerPage, guestName)).toBeVisible();

    // --- The owner is notified, and approves from the members page ---
    await ownerPage.goto("/notifications");
    await expect(
      ownerPage.getByText(`${newcomer.username} says they're ${guestName}`, { exact: false }),
    ).toBeVisible();
    await ownerPage.goto(`/collections/${pod.id}/members`);
    await ownerPage
      .getByTestId("claim-request")
      .filter({ hasText: newcomer.username })
      .getByRole("button", { name: `Approve ${newcomer.username} as ${guestName}` })
      .click();
    await expect(ownerPage.getByTestId("claim-request")).toHaveCount(0, { timeout: 15_000 });
    await ownerContext.close();

    // Both matches now show the newcomer's account in the guest's seat.
    for (const matchId of [firstMatchId, secondMatchId]) {
      await newcomerPage.goto(`/match/${matchId}`);
      await expect(
        participantRow(newcomerPage, newcomer.username),
      ).toBeVisible();
      await expect(
        participantRow(newcomerPage, newcomer.username),
      ).toContainText("Krenko, Mob Boss");
      await expect(participantRow(newcomerPage, guestName)).toHaveCount(0);
    }

    // The newcomer hears the answer.
    await newcomerPage.goto("/notifications");
    await expect(newcomerPage.getByText(`You're now ${guestName}`, { exact: false })).toBeVisible();

    // The link works once.
    await newcomerPage.goto(invitePath);
    await expect(
      newcomerPage.getByRole("heading", { name: "Invite link not found" }),
    ).toBeVisible();
    await newcomerContext.close();
  });
});

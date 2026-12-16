import { expect, test } from "@playwright/test";
import { createUser } from "./support/supabase-admin";
import { signIn } from "./support/pages";

test("a player sends a friend request and the other accepts it from the notification bell", async ({
  browser,
}) => {
  const sender = await createUser("sender");
  const receiver = await createUser("receiver");

  const senderContext = await browser.newContext();
  const senderPage = await senderContext.newPage();
  await signIn(senderPage, sender);
  await senderPage.goto("/friends/find");
  await senderPage.getByPlaceholder("Search by username...").fill(receiver.username);
  await senderPage.getByRole("button", { name: "Search" }).click();
  await senderPage.getByRole("button", { name: "Add Friend" }).click();
  await expect(senderPage.getByText("Request Sent")).toBeVisible();

  const receiverContext = await browser.newContext();
  const receiverPage = await receiverContext.newPage();
  await signIn(receiverPage, receiver);
  await receiverPage.goto("/");

  const bell = receiverPage.getByRole("button", { name: "Notifications (1 new)" });
  await expect(bell).toBeVisible();
  await bell.click();
  await expect(
    receiverPage.getByText(`${sender.username} sent you a friend request`)
  ).toBeVisible();

  await receiverPage.goto("/notifications");
  await receiverPage.getByRole("button", { name: "Accept" }).click();

  // The sender now sees the receiver as a friend, and gets told about it.
  await senderPage.goto("/friends");
  await expect(senderPage.getByText(receiver.username).first()).toBeVisible();
  await senderPage.goto("/notifications");
  await expect(
    senderPage.getByText(`${receiver.username} accepted your friend request`)
  ).toBeVisible();

  await senderContext.close();
  await receiverContext.close();
});

import { expect, test } from "@playwright/test";
import { createPod, createPodInvite, createUser, TEST_PASSWORD, uniqueSuffix } from "./support/supabase-admin";
import { isolateExternalServices } from "./support/pages";

test("a new player signs up from a pod invite, sets up a profile, and edits it later", async ({ page }) => {
  const owner = await createUser("owner");
  const pod = await createPod(owner, []);
  const token = await createPodInvite(pod.id, owner.id);
  const suffix = uniqueSuffix();
  await isolateExternalServices(page);

  // --- The invite asks them to log in; they make an account instead ---
  await page.goto(`/invite/${token}`);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(`signup.${suffix}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  // --- Setup comes first: name, username, avatar ---
  await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
  const username = page.getByLabel("Username");
  // Nothing from the email address is offered or published
  await expect(username).toHaveValue("");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter a display name.")).toBeVisible();
  await page.getByLabel("Display name").fill(`Big Mike ${suffix}`);
  await expect(username).toHaveValue(`big_mike_${suffix}`);
  await expect(page.getByText(`@big_mike_${suffix} is available.`)).toBeVisible();
  await username.fill(owner.username);
  await expect(page.getByText(`@${owner.username} is taken.`)).toBeVisible();
  await username.fill(`mike_${suffix}`);

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search commanders").fill("Krenko");
  await page.getByRole("region", { name: "Search results" }).getByRole("button", { name: "Krenko, Mob Boss" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // --- Then on to the invite they opened ---
  await expect(page).toHaveURL(new RegExp(`/invite/${token}$`));
  await page.getByRole("button", { name: `Join ${pod.name}` }).click();
  await expect(page).toHaveURL(new RegExp(`/collections/${pod.id}$`));
  await page.goto(`/collections/${pod.id}/members`);
  await expect(page.getByRole("link", { name: `Big Mike ${suffix}` })).toBeVisible();

  // --- Later: a photo and a new display name ---
  await page.goto("/settings/profile");
  await page.getByLabel("Upload photo", { exact: true }).setInputFiles("public/storm-of-saruman.jpg");
  const avatar = page.getByTestId("player-plate").locator("img").last();
  await expect(avatar).toHaveAttribute("src", /\/storage\/v1\/object\/public\/avatars\//);
  await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(320);
  await page.getByLabel("Display name").fill(`Mike ${suffix}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  // --- A new username moves the profile, and the old link still works ---
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByLabel("Username").fill(`mikey_${suffix}`);
  await page.getByRole("button", { name: "Change username" }).click();
  await expect(page.getByText(/You can change it again on/)).toBeVisible();
  await page.goto(`/player/mike_${suffix}`);
  await expect(page).toHaveURL(new RegExp(`/player/mikey_${suffix}$`));
  await expect(page.getByRole("heading", { name: `Mike ${suffix}` })).toBeVisible();
});

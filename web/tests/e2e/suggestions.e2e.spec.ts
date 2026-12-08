import { expect, test, type Page } from "@playwright/test";

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("browser uses the real demo backend and shows fallback messages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Birthday preset" }).click();
  await page.getByRole("button", { name: "Friend preset" }).click();
  await page.getByRole("button", { name: "Generate messages" }).click();

  await expect(page.getByText("AI is unavailable or demo mode is active. Here are alternative messages.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expectNoHorizontalOverflow(page);
});

test("Brazilian Portuguese flow returns Portuguese messages from the real demo backend", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Português (Brasil)" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await page.getByRole("button", { name: "Sugestão Aniversário" }).click();
  await page.getByRole("button", { name: "Sugestão Amigo" }).click();
  await page.getByRole("button", { name: "Gerar mensagens" }).click();

  await expect(page.getByText("A IA está indisponível ou o modo demonstração está ativo. Aqui estão mensagens alternativas.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("article").first()).toContainText("Feliz aniversário");
  await expectNoHorizontalOverflow(page);
});

test("page has no horizontal overflow before results", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find the right words" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("real backend rate limit exposes Retry-After to the browser across origins", async ({ page }) => {
  const apiUrl = process.env.E2E_RATE_LIMITED_API_URL;
  test.skip(!apiUrl, "rate-limited backend is started by scripts/run-e2e.mjs");
  await page.goto("/");

  const responses = await page.evaluate(async (url) => {
    const send = async () => {
      const response = await fetch(`${url}/api/v1/suggestions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ occasion: "Birthday", relationship: "Friend" }),
      });
      return { status: response.status, retryAfter: response.headers.get("retry-after") };
    };
    return [await send(), await send()];
  }, apiUrl ?? "");

  const [, limited] = responses;
  expect(limited.status).toBe(429);
  expect(Number(limited.retryAfter)).toBeGreaterThan(0);
});

test("intercepted AI response exposes loading and success states", async ({ page }) => {
  await page.route("**/api/v1/suggestions", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ suggestions: ["A warm message", "Another warm message"], source: "ai" }),
    });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Occasion" }).fill("Anniversary");
  await page.getByRole("textbox", { name: "Relationship" }).fill("Partner");
  await page.getByRole("button", { name: "Generate messages" }).click();

  await expect(page.getByRole("button", { name: "Generating messages" })).toBeDisabled();
  await expect(page.getByText("A warm message")).toBeVisible();
  await expect(page.getByText("Created for Anniversary and Partner")).toBeVisible();
});

test("intercepted server error keeps inputs and allows manual retry", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/suggestions", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Internal error" } }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ suggestions: ["Recovered one", "Recovered two"], source: "ai" }) });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Occasion" }).fill("Graduation");
  await page.getByRole("textbox", { name: "Relationship" }).fill("Sibling");
  await page.getByRole("button", { name: "Generate messages" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Something went wrong" })).toContainText("We could not create messages");
  await expect(page.getByRole("textbox", { name: "Occasion" })).toHaveValue("Graduation");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Recovered one")).toBeVisible();
});

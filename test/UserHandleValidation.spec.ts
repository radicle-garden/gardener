import { expect, test } from "@playwright/test";

import { retrieveCsrfToken } from "./retrieveCsrfToken";

test.describe("Username Validation", () => {
  let csrfToken: string;

  test.beforeEach(async ({ request }) => {
    csrfToken = await retrieveCsrfToken(request, "/signup");
  });

  test("should allow valid username formats", async ({ request }) => {
    const validHandles = [
      "validuser",
      "valid-user",
      "valid_user",
      "valid123",
      "VALIDUSER",
      "Valid_User-123",
    ];

    for (const handle of validHandles) {
      const response = await request.post(`/api/signup`, {
        data: {
          email: `${handle}@example.com`,
          password: "Password123!",
          handle: handle,
          _csrf: csrfToken,
        },
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status()).not.toBe(400);

      csrfToken = await retrieveCsrfToken(request, "/signup");
    }
  });

  test("should reject invalid handle formats", async ({ request }) => {
    const invalidHandles = [
      "invalid user", // contains space
      "invalid@user", // contains @
      "invalid.user", // contains .
      "invalid!user", // contains !
      "invalid#user", // contains #
      "invalid$user", // contains $
      "invalid%user", // contains %
      "invalid&user", // contains &
      "invalid*user", // contains *
      "invalid(user)", // contains ()
      "invalid+user", // contains +
      "invalid=user", // contains =
      "invalid/user", // contains /
      "invalid\\user", // contains \
      "invalid|user", // contains |
      "invalid:user", // contains :
      "invalid;user", // contains ;
      "invalid,user", // contains ,
      "invalid<user>", // contains <>
      "invalid?user", // contains ?
      "invalid~user", // contains ~
      "invalid`user", // contains `
      "invalid'user", // contains '
      'invalid"user', // contains "
      "_invaliduser", // starts with underscore
      "-invaliduser", // starts with -
      "1invaliduser", // starts with number
    ];

    for (const handle of invalidHandles) {
      const response = await request.post(`/api/signup`, {
        data: {
          email: `test-${Date.now()}@example.com`,
          password: "Password123!",
          handle: handle,
          _csrf: csrfToken,
        },
        headers: { "Content-Type": "application/json" },
      });

      expect([400, 500]).toContain(response.status());

      const data = await response.json();
      expect(data).toHaveProperty("success", false);
      expect(data).toHaveProperty("error");

      csrfToken = await retrieveCsrfToken(request, "/signup");
    }
  });

  test("should provide specific error message for invalid handle format", async ({
    request,
  }) => {
    const response = await request.post(`/api/signup`, {
      data: {
        email: "test-specific-error@example.com",
        password: "Password123!",
        handle: "invalid user with spaces",
        _csrf: csrfToken,
      },
      headers: { "Content-Type": "application/json" },
    });

    expect([400, 500]).toContain(response.status());

    const data = await response.json();
    expect(data).toHaveProperty("success", false);
    expect(data).toHaveProperty("error");

    expect(data.error).toContain(
      "property handle has failed the following constraints",
    );
  });
});

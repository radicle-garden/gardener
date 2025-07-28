import jwt from "jsonwebtoken";

import { expect, test as setup } from "@playwright/test";

import { retrieveCsrfToken } from "./retrieveCsrfToken";

const authFile = "playwright/.auth/user.json";
const TEST_USER = {
  email: "test-user@example.com",
  handle: "testuser",
  password: "testpassword123",
};

setup("authenticate", async ({ request }) => {
  let csrfToken: string;
  // let authCookies: string[];

  csrfToken = await retrieveCsrfToken(request, "/signup");

  const signupResponse = await request.post(`/api/signup`, {
    data: {
      email: TEST_USER.email,
      password: TEST_USER.password,
      handle: TEST_USER.handle,
      _csrf: csrfToken,
    },
    headers: { "Content-Type": "application/json" },
  });
  expect(signupResponse.status()).toBe(201);

  const verificationToken = jwt.sign(
    { id: 1, email: TEST_USER.email },
    process.env.APP_SECRET || "supersecuresecret",
  );

  const verifyResponse = await request.get(
    `/api/signup/verify-email?token=${verificationToken}`,
  );
  console.log(verifyResponse.status());
  expect(verifyResponse.status()).toBe(200);

  const loginResponse = await request.post(`/api/login/password`, {
    data: {
      email: TEST_USER.email,
      password: TEST_USER.password,
      _csrf: csrfToken,
    },
    headers: { "Content-Type": "application/json" },
  });
  expect(loginResponse.ok()).toBeTruthy();

  await request.storageState({ path: authFile });
});

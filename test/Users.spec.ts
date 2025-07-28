import { expect, test } from "@playwright/test";

import { SeededRadicleRepository } from "../src/entity/SeededRadicleRepository";

import { retrieveCsrfToken } from "./retrieveCsrfToken";

const TEST_USER = {
  email: "test-user@example.com",
  handle: "testuser",
  password: "testpassword123",
};

let NODE_ID: string;
const REPO_ID = "zYpmqtrbkt2Die7c1T1kY7wE3ytD";
const NON_EXISTENT_NODE_ID = "z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS4";

async function checkNodeStatus(request) {
  let statusOk = false;
  let statusResponse;
  for (let i = 0; i < 5; i++) {
    statusResponse = await request.get(`/api/nodes/${NODE_ID}/status`);
    if (statusResponse.status() === 200) {
      statusOk = true;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  if (!statusOk) {
    throw new Error("Node status check failed after 5 attempts");
  }
  return statusResponse;
}

test.describe("API Tests", () => {
  test.describe("Authentication", () => {
    let csrfToken: string;

    test.beforeEach(async ({ request }) => {
      csrfToken = await retrieveCsrfToken(request, "/signup");
    });

    test("should get user profile when authenticated", async ({ request }) => {
      const response = await request.get(`/api/profile`);

      expect(response.ok()).toBeTruthy();
      const profileData = await response.json();
      expect(profileData).toHaveProperty("content.handle", TEST_USER.handle);
    });
  });

  test.describe("User and Node Management", () => {
    let csrfToken: string;
    test.beforeEach(async ({ request }) => {
      csrfToken = await retrieveCsrfToken(request, "/profile");
    });

    test("should retrieve user by username", async ({ request }) => {
      const response = await request.get(`/api/${TEST_USER.handle}`);

      expect(response.ok()).toBeTruthy();
      const userData = await response.json();
      expect(userData).toHaveProperty("success", true);
      expect(userData.content.handle).toBe(TEST_USER.handle);
      NODE_ID = userData.content.nodes[0].node_id;
      console.log(JSON.stringify(userData.content.nodes));
    });

    test("should seed and unseed a repository", async ({ request }) => {
      await checkNodeStatus(request);

      const seedResponse = await request.post(
        `/api/nodes/${NODE_ID}/seeded/${REPO_ID}`,
        {
          data: {
            _csrf: csrfToken,
          },
        },
      );

      expect(seedResponse.status()).toBe(200);
      const seedBody = await seedResponse.json();
      expect(seedBody).toHaveProperty("success", true);

      let getSeededResponse = await request.get(`/api/nodes/${NODE_ID}/seeded`);
      expect(getSeededResponse.status()).toBe(200);
      let seededRepos = await getSeededResponse.json();
      expect(seededRepos).toHaveProperty("success", true);
      expect(
        seededRepos.content.some(
          (repo: SeededRadicleRepository) => repo.repository_id === REPO_ID,
        ),
      ).toBeTruthy();

      const unseedResponse = await request.delete(
        `/api/nodes/${NODE_ID}/seeded/${REPO_ID}`,
        {
          data: {
            _csrf: csrfToken,
          },
        },
      );

      expect(unseedResponse.ok()).toBeTruthy();
      expect(unseedResponse.status()).toBe(200);
      const unseedBody = await unseedResponse.json();
      expect(unseedBody).toHaveProperty("success", true);

      getSeededResponse = await request.get(`/api/nodes/${NODE_ID}/seeded`);
      expect(getSeededResponse.status()).toBe(404);
    });

    test("should get node config", async ({ request }) => {
      const response = await request.get(`/api/nodes/${NODE_ID}/config`);

      expect(response.status()).toBe(200);
      const configData = await response.json();
      expect(configData).toHaveProperty("success", true);
      expect(configData).toHaveProperty("content.node");
    });

    test("should return node status when user is the owner", async ({
      request,
    }) => {
      if (!NODE_ID) {
        test.skip();
        return;
      }
      const response = await checkNodeStatus(request);

      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data).toHaveProperty("success", true);
      expect(data).toHaveProperty("content");
    });

    test("should return 404 when node does not exist or user is not the owner", async ({
      request,
    }) => {
      const response = await request.get(
        `/api/nodes/${NON_EXISTENT_NODE_ID}/status`,
      );

      expect(response.status()).toBe(404);
      const data = await response.json();
      expect(data).toHaveProperty("success", false);
      expect(data).toHaveProperty("error");
      expect(data.error).toContain("No active node found");
    });
  });
});

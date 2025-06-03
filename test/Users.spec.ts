import {expect, test} from "@playwright/test";
import {retrieveCsrfToken} from "./retrieveCsrfToken";

const TEST_USER = {
    email: 'test-user@example.com',
    handle: 'testuser',
    password: 'testpassword123'
};

// Test data and variables
let NODE_ID: string;
const REPO_ID = 'zYpmqtrbkt2Die7c1T1kY7wE3ytD';
const EXTERNAL_NODE_ID = 'z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS3';

// Define a test fixture for authenticated context
test.describe('API Tests', () => {

    // Authentication tests
    test.describe('Authentication', () => {
        let csrfToken: string;

        test.beforeEach(async ({ request }) => {
            csrfToken = await retrieveCsrfToken(request, '/signup');
        });

        test('should get user profile when authenticated', async ({ request }) => {
            const response = await request.get(`/api/profile`);

            expect(response.ok()).toBeTruthy();
            const profileData = await response.json();
            expect(profileData).toHaveProperty('content.handle', TEST_USER.handle);
        });

        test('should update user profile', async ({ request }) => {
            const response = await request.put(`/api/profile`, {
                data: {
                    description: 'Test description',
                    avatar_img: 'test_avatar.jpg',
                    banner_img: 'test_banner.jpg',
                    _csrf: csrfToken
                },
            });

            expect(response.ok()).toBeTruthy();
            const profileData = await response.json();
            expect(profileData).toHaveProperty('success', true);
            expect(profileData.content.description).toBe('Test description');
            expect(profileData.content.avatar_img).toBe('test_avatar.jpg');
            expect(profileData.content.banner_img).toBe('test_banner.jpg');
        });

    });

    test.describe('User and Node Management', () => {
        let csrfToken: string;
        test.beforeEach(async ({ request }) => {
            csrfToken = await retrieveCsrfToken(request, '/profile');
        });

        test('should retrieve user by ID', async ({ request }) => {
            const response = await request.get(`/api/users/1`);

            expect(response.ok()).toBeTruthy();
            const userData = await response.json();
            expect(userData).toHaveProperty('success', true);
            expect(userData.content.id).toBe(1);
            NODE_ID = userData.content.nodes[0].node_id;
        });

        test('should create and remove node alias', async ({ request }) => {
            // Create node alias
            const createAliasResponse = await request.post(`/api/profile/externalNodes/${EXTERNAL_NODE_ID}`, {
                data: {
                    alias: 'test-alias',
                    _csrf: csrfToken
                }
            });

            expect(createAliasResponse.ok()).toBeTruthy();
            const createAliasData = await createAliasResponse.json();
            expect(createAliasData).toHaveProperty('success', true);


            // Remove node alias
            const removeAliasResponse = await request.delete(`/api/profile/externalNodes/${EXTERNAL_NODE_ID}`, {
                data: {
                    alias: 'test-alias',
                    _csrf: csrfToken
                },
            });

            expect(removeAliasResponse.ok()).toBeTruthy();
            const removeAliasData = await removeAliasResponse.json();
            expect(removeAliasData).toHaveProperty('success', true);

        });


        test('should get pinned repositories', async ({ request }) => {
            const response = await request.get(`/api/nodes/${NODE_ID}/pinned`);

            expect(response.ok()).toBeTruthy();
            const pinnedRepos = await response.json();
            expect(Array.isArray(pinnedRepos.content)).toBeTruthy();
        });

        test('should seed and unseed a repository', async ({ request }) => {
            // Seed repository
            const seedResponse = await request.post(`/api/nodes/${NODE_ID}/seeded/${REPO_ID}`, {
                data: {
                    _csrf: csrfToken
                }
            });

            expect(seedResponse.status()).toBe(200);
            const seedBody = await seedResponse.json();
            expect(seedBody).toHaveProperty('success', true);

            // Unseed repository
            const unseedResponse = await request.delete(`/api/nodes/${NODE_ID}/seeded/${REPO_ID}`, {
                data: {
                    _csrf: csrfToken
                }
            });

            expect(unseedResponse.ok()).toBeTruthy();
            expect(unseedResponse.status()).toBe(200);
            const unseedBody = await unseedResponse.json();
            expect(unseedBody).toHaveProperty('success', true);


        });


        test('should get node config', async ({ request }) => {
            const response = await request.get(`/api/nodes/${NODE_ID}/config`);

            expect(response.ok()).toBeTruthy();
            const configData = await response.json();
            expect(configData).toHaveProperty('success', true);
            expect(configData).toHaveProperty('content.node');
        });


        test('should pin and unpin a repository', async ({ request }) => {
            // Pin repository
            const pinResponse = await request.post(`/api/nodes/${NODE_ID}/pinned/${REPO_ID}`, {
                data: {
                    _csrf: csrfToken
                }
            });

            expect(pinResponse.status()).toBe(201);
            const pinBody = await pinResponse.json();
            expect(pinBody).toHaveProperty('success', true);


            // Verify it's in pinned repos
            const getPinnedResponse = await request.get(`/api/nodes/${NODE_ID}/pinned`);

            expect(getPinnedResponse.status()).toBe(200);
            const pinnedRepos = await getPinnedResponse.json();

            console.log(JSON.stringify(pinnedRepos.content))

            expect(pinnedRepos.content.some((repo: string) => repo.includes(REPO_ID))).toBeTruthy();

            // Unpin repository
            const unpinResponse = await request.delete(`/api/nodes/${NODE_ID}/pinned/${REPO_ID}`, {
                data: {
                    _csrf: csrfToken
                }
            });

            expect(unpinResponse.status()).toBe(200);
            const unpinBody = await unpinResponse.json();
            expect(unpinBody).toHaveProperty('success', true);

        });
    });


});
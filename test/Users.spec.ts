import {expect, test} from "@playwright/test";
import {retrieveCsrfToken} from "./retrieveCsrfToken";
import Config from "../src/providers/Config";
import {SeededRadicleRepository} from "../src/entity/SeededRadicleRepository";

const TEST_USER = {
    email: 'test-user@example.com',
    handle: 'testuser',
    password: 'testpassword123'
};

// Test data and variables
let NODE_ID: string;
const REPO_ID = 'zYpmqtrbkt2Die7c1T1kY7wE3ytD';
const EXTERNAL_NODE_ID = 'z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS3';
const NON_EXISTENT_NODE_ID = 'z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS4';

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
        throw new Error('Node status check failed after 5 attempts');
    }
    return statusResponse;
}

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

    });

    test.describe('User Profile', () => {
        let csrfToken: string;

        test.beforeEach(async ({ request }) => {
            csrfToken = await retrieveCsrfToken(request, '/profile');
        });


        test('should update profile fields', async ({ request }) => {
            const descResponse = await request.put(`/api/profile`, {
                data: {
                    description: 'Test description',
                    _csrf: csrfToken
                },
            });

            expect(descResponse.status()).toBe(200);
            const descData = await descResponse.json();
            expect(descData).toHaveProperty('success', true);

            // Then update the avatar
            const avatarResponse = await request.put(`/api/profile/avatar`, {
                data: {
                    fileUrl: `${Config.config().s3PublicUrl}/${Config.config().s3BucketName}/avatars/test_avatar.jpg`,
                    _csrf: csrfToken
                },
            });
            expect(avatarResponse.status()).toBe(200);
            const avatarData = await avatarResponse.json();
            expect(avatarData).toHaveProperty('success', true);


            // Then update the banner
            const bannerResponse = await request.put(`/api/profile/banner`, {
                data: {
                    fileUrl: `${Config.config().s3PublicUrl}/${Config.config().s3BucketName}/avatars/test_banner.jpg`,
                    _csrf: csrfToken
                },
            });
            expect(bannerResponse.status()).toBe(200);
            const bannerData = await bannerResponse.json();
            expect(bannerData).toHaveProperty('success', true);


            // Finally, get the profile to verify all updates
            const profileResponse = await request.get(`/api/profile`);
            expect(profileResponse.status()).toBe(200);
            const profileData = await profileResponse.json();
            expect(profileData).toHaveProperty('success', true);
            expect(profileData.content.description).toBe('Test description');
            expect(profileData.content.avatar_img).toBe(`${Config.config().s3PublicUrl}/${Config.config().s3BucketName}/avatars/test_avatar.jpg`);
            expect(profileData.content.banner_img).toBe(`${Config.config().s3PublicUrl}/${Config.config().s3BucketName}/avatars/test_banner.jpg`);
        });


        test('should get presigned URL for avatar upload', async ({ request }) => {
            const response = await request.post(`/api/profile/avatar/presigned`, {
                data: {
                    contentType: 'image/jpeg',
                    _csrf: csrfToken
                }
            });

            expect(response.ok()).toBeTruthy();
            const data = await response.json();
            expect(data).toHaveProperty('success', true);
            expect(data).toHaveProperty('content.presignedUrl');
            expect(data).toHaveProperty('content.fileUrl');
            expect(data.content.presignedUrl).toContain('avatars/');
            expect(data.content.fileUrl).toContain('avatars/');
        });

        test('should get presigned URL for banner upload', async ({ request }) => {
            const response = await request.post(`/api/profile/banner/presigned`, {
                data: {
                    contentType: 'image/png',
                    _csrf: csrfToken
                }
            });

            expect(response.ok()).toBeTruthy();
            const data = await response.json();
            expect(data).toHaveProperty('success', true);
            expect(data).toHaveProperty('content.presignedUrl');
            expect(data).toHaveProperty('content.fileUrl');
            expect(data.content.presignedUrl).toContain('banners/');
            expect(data.content.fileUrl).toContain('banners/');
        });

        test('should reject non-image content types for avatar', async ({ request }) => {
            const response = await request.post(`/api/profile/avatar/presigned`, {
                data: {
                    contentType: 'application/pdf',
                    _csrf: csrfToken
                }
            });

            expect(response.status()).toBe(400);
            const data = await response.json();
            expect(data).toHaveProperty('success', false);
            expect(data).toHaveProperty('error', 'Only image files are allowed');
        });

        test('should reject missing content type for banner', async ({ request }) => {
            const response = await request.post(`/api/profile/banner/presigned`, {
                data: {
                    _csrf: csrfToken
                }
            });

            expect(response.status()).toBe(400);
            const data = await response.json();
            expect(data).toHaveProperty('success', false);
            expect(data).toHaveProperty('error', 'Content type is required');
        });
    });

    test.describe('User and Node Management', () => {
        let csrfToken: string;
        test.beforeEach(async ({ request }) => {
            csrfToken = await retrieveCsrfToken(request, '/profile');
        });

        test('should retrieve user by username', async ({ request }) => {
            const response = await request.get(`/api/${TEST_USER.handle}`);

            expect(response.ok()).toBeTruthy();
            const userData = await response.json();
            expect(userData).toHaveProperty('success', true);
            expect(userData.content.handle).toBe(TEST_USER.handle);
            NODE_ID = userData.content.nodes[0].node_id;
            console.log(JSON.stringify(userData.content.nodes))
        });

        // test('should not include deleted nodes when retrieving user by username', async ({ request }) => {
        //     // First, create an external node with alias (which we'll delete later)
        //     const createAliasResponse = await request.post(`/api/profile/externalNodes/${EXTERNAL_NODE_ID}`, {
        //         data: {
        //             alias: 'node-to-delete',
        //             _csrf: csrfToken
        //         }
        //     });
        //
        //     expect(createAliasResponse.ok()).toBeTruthy();
        //
        //     // Get the user to verify the node was added
        //     const initialResponse = await request.get(`/api/${TEST_USER.handle}`);
        //     expect(initialResponse.ok()).toBeTruthy();
        //     const initialUserData = await initialResponse.json();
        //
        //     // Find the node we just created
        //     const createdNode = initialUserData.content.nodes.find(node => node.alias === 'node-to-delete');
        //     expect(createdNode).toBeTruthy();
        //
        //     // Now mark the node as deleted (we'll use the API endpoint to remove it)
        //     const deleteResponse = await request.delete(`/api/profile/externalNodes/${EXTERNAL_NODE_ID}`, {
        //         data: {
        //             _csrf: csrfToken
        //         }
        //     });
        //
        //     expect(deleteResponse.ok()).toBeTruthy();
        //
        // });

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

            expect(removeAliasResponse.status()).toBe(200);
            const removeAliasData = await removeAliasResponse.json();
            expect(removeAliasData).toHaveProperty('success', true);

            // Now get the user again and verify the deleted node is not included
            const finalResponse = await request.get(`/api/${TEST_USER.handle}`);
            expect(finalResponse.status()).toBe(200);
            const finalUserData = await finalResponse.json();

            // Verify the deleted node is not included in the response
            const deletedNode = finalUserData.content.nodes.find(node => node.alias === 'test-alias');
            expect(deletedNode).toBeUndefined();


        });


        test('should get pinned repositories', async ({ request }) => {
            const response = await request.get(`/api/nodes/${NODE_ID}/pinned`);

            expect(response.status()).toBe(200);
            const pinnedRepos = await response.json();
            expect(Array.isArray(pinnedRepos.content)).toBeTruthy();
        });

        test('should seed and unseed a repository', async ({ request }) => {
            // Wait for node to be running
            await checkNodeStatus(request);

            // Seed repository
            const seedResponse = await request.post(`/api/nodes/${NODE_ID}/seeded/${REPO_ID}`, {
                data: {
                    _csrf: csrfToken
                }
            });

            expect(seedResponse.status()).toBe(200);
            const seedBody = await seedResponse.json();
            expect(seedBody).toHaveProperty('success', true);

            // verify seeded repository is returned in list
            let getSeededResponse = await request.get(`/api/nodes/${NODE_ID}/seeded`);
            expect(getSeededResponse.status()).toBe(200);
            let seededRepos = await getSeededResponse.json();
            expect(seededRepos).toHaveProperty('success', true);
            expect(seededRepos.content.some((repo: SeededRadicleRepository) => repo.repository_id === REPO_ID)).toBeTruthy();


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

            // verify unseeded repository is not returned in list
            getSeededResponse = await request.get(`/api/nodes/${NODE_ID}/seeded`);
            expect(getSeededResponse.status()).toBe(404);

        });


        test('should get node config', async ({ request }) => {
            const response = await request.get(`/api/nodes/${NODE_ID}/config`);

            expect(response.status()).toBe(200);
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

        test('should return node status when user is the owner', async ({ request }) => {
            // Skip if no owned node was found
            if (!NODE_ID) {
                test.skip();
                return;
            }
            const response = await checkNodeStatus(request);

            expect(response.status()).toBe(200);
            const data = await response.json();
            expect(data).toHaveProperty('success', true);
            expect(data).toHaveProperty('content');
        });

        test('should return 404 when node does not exist or user is not the owner', async ({ request }) => {
            const response = await request.get(`/api/nodes/${NON_EXISTENT_NODE_ID}/status`);

            expect(response.status()).toBe(404);
            const data = await response.json();
            expect(data).toHaveProperty('success', false);
            expect(data).toHaveProperty('error');
            expect(data.error).toContain('No active node found');
        });
    });


});

import {expect, test as setup} from '@playwright/test';
import {retrieveCsrfToken} from "./retrieveCsrfToken";
import jwt from "jsonwebtoken";

const authFile = 'playwright/.auth/user.json';
const TEST_USER = {
    email: 'test-user@example.com',
    handle: 'testuser',
    password: 'testpassword123'
};

setup('authenticate', async ({ request }) => {
    let csrfToken: string;
    // let authCookies: string[];

    // Setup - create a user and authenticate
        csrfToken = await retrieveCsrfToken(request, '/signup');

        // Sign up a test user
        const signupResponse = await request.post(`/api/signup`, {
            data: {
                email: TEST_USER.email,
                password: TEST_USER.password,
                handle: TEST_USER.handle,
                _csrf: csrfToken
            },
            headers: { 'Content-Type': 'application/json' }
        });
        expect(signupResponse.status()).toBe(201);

        // Create and send email verification token
        const verificationToken = jwt.sign(
            {id: 1, email: TEST_USER.email},
            process.env.APP_SECRET || 'supersecuresecret'
        );

        // Verify email
        const verifyResponse = await request.get(`/api/signup/verify-email?token=${verificationToken}`);
        console.log(verifyResponse.status())
        expect(verifyResponse.status()).toBe(200);


        // Login with the test user
        const loginResponse = await request.post(`/api/login/password`, {
            data: {
                email: TEST_USER.email,
                password: TEST_USER.password,
                _csrf: csrfToken
            },
            headers: { 'Content-Type': 'application/json' }
        });
        expect(loginResponse.ok()).toBeTruthy();

        // Save authentication cookies for subsequent requests
        // authCookies = loginResponse.headers()['set-cookie']?.split(', ') || [];
        await request.storageState({ path: authFile });
});
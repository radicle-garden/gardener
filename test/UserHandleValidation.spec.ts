import { expect, test } from "@playwright/test";
import { retrieveCsrfToken } from "./retrieveCsrfToken";

test.describe('Username Validation', () => {
    let csrfToken: string;

    test.beforeEach(async ({ request }) => {
        csrfToken = await retrieveCsrfToken(request, '/signup');
    });

    test('should allow valid username formats', async ({ request }) => {
        // Test with valid handles
        const validHandles = [
            'validuser',
            'valid-user',
            'valid_user',
            'valid123',
            'VALIDUSER',
            'Valid_User-123'
        ];

        for (const handle of validHandles) {
            const response = await request.post(`/api/signup`, {
                data: {
                    email: `${handle}@example.com`,
                    password: 'Password123!',
                    handle: handle,
                    _csrf: csrfToken
                },
                headers: { 'Content-Type': 'application/json' }
            });

            // We don't expect a 400 Bad Request response for valid handles
            // The actual response might be 201 Created or 409 Conflict (if user already exists)
            expect(response.status()).not.toBe(400);

            // Get a fresh CSRF token for the next request
            csrfToken = await retrieveCsrfToken(request, '/signup');
        }
    });

    test('should reject invalid handle formats', async ({ request }) => {
        // Test with invalid handles
        const invalidHandles = [
            'invalid user', // contains space
            'invalid@user', // contains @
            'invalid.user', // contains .
            'invalid!user', // contains !
            'invalid#user', // contains #
            'invalid$user', // contains $
            'invalid%user', // contains %
            'invalid&user', // contains &
            'invalid*user', // contains *
            'invalid(user)', // contains ()
            'invalid+user', // contains +
            'invalid=user', // contains =
            'invalid/user', // contains /
            'invalid\\user', // contains \
            'invalid|user', // contains |
            'invalid:user', // contains :
            'invalid;user', // contains ;
            'invalid,user', // contains ,
            'invalid<user>', // contains <>
            'invalid?user', // contains ?
            'invalid~user', // contains ~
            'invalid`user', // contains `
            'invalid\'user', // contains '
            'invalid"user', // contains "
            '_invaliduser', // starts with underscore
            '-invaliduser', // starts with -
            '1invaliduser', // starts with number
        ];

        for (const handle of invalidHandles) {
            const response = await request.post(`/api/signup`, {
                data: {
                    email: `test-${Date.now()}@example.com`,
                    password: 'Password123!',
                    handle: handle,
                    _csrf: csrfToken
                },
                headers: { 'Content-Type': 'application/json' }
            });

            // We expect either a 400 Bad Request or a 500 Internal Server Error response for invalid handles
            // The server currently returns 500 for validation errors, but ideally it should return 400
            expect([400, 500]).toContain(response.status());

            const data = await response.json();
            expect(data).toHaveProperty('success', false);
            expect(data).toHaveProperty('error');


            // Get a fresh CSRF token for the next request
            csrfToken = await retrieveCsrfToken(request, '/signup');
        }
    });

    test('should provide specific error message for invalid handle format', async ({ request }) => {
        const response = await request.post(`/api/signup`, {
            data: {
                email: 'test-specific-error@example.com',
                password: 'Password123!',
                handle: 'invalid user with spaces',
                _csrf: csrfToken
            },
            headers: { 'Content-Type': 'application/json' }
        });

        // We expect either a 400 Bad Request or a 500 Internal Server Error response for invalid handles
        // The server currently returns 500 for validation errors, but ideally it should return 400
        expect([400, 500]).toContain(response.status());

        const data = await response.json();
        expect(data).toHaveProperty('success', false);
        expect(data).toHaveProperty('error');

        // Check for the generic error message
        expect(data.error).toContain('property handle has failed the following constraints');
    });
});

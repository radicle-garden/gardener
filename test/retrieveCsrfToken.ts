import {APIRequestContext, expect} from "@playwright/test";

export async function retrieveCsrfToken(request: APIRequestContext, urlPath: string) {
    // Note: urlPath parameter is kept for backward compatibility but is no longer used
    // as we now use the dedicated API endpoint for retrieving CSRF tokens

    // Get CSRF token from the dedicated API endpoint
    const csrfResponse = await request.get('/api/csrf-token');
    expect(csrfResponse.ok()).toBeTruthy();

    // Extract CSRF token from the JSON response
    const responseData = await csrfResponse.json();
    const csrfToken = responseData.csrfToken;
    expect(csrfToken).toBeTruthy();
    return csrfToken;
}

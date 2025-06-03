import {APIRequestContext, expect} from "@playwright/test";

export async function retrieveCsrfToken(request: APIRequestContext, urlPath: string) {
    // Get CSRF token from login page
    const loginPageResponse = await request.get(urlPath);
    expect(loginPageResponse.ok()).toBeTruthy();
    const loginPageHtml = await loginPageResponse.text();

    // Extract CSRF token from the login page
    const csrfMatch = loginPageHtml.match(/<input[^>]*name="_csrf"[^>]*value="([^"]*)"[^>]*>/);
    let csrfToken = csrfMatch ? csrfMatch[1] : '';
    expect(csrfToken).toBeTruthy();
    return csrfToken;
}
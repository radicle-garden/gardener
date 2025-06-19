# Radicle Gardener

The API behind radicle.garden, the managed radicle service. This project uses [Bun](https://bun.sh) as the JavaScript runtime.

This API performs the following tasks:
- Auth
- User Management
- Spinning up Radicle nodes on behalf of users

## Dev

0. `bun install`
1. Copy the `.env.example` file to `.env`.
2. `bun run dev`
3. Visit [localhost:3000/login](http://localhost:3000/login) and click sign up to create an account.
4. Without credentials you won't receive an email to verify your account - instead manually run `sqlite3 ./storage/garden_app.sqlite "update user set email_verified=1"` to verify your account.
5. You can now sign in.

## API Documentation

When running in development mode (`NODE_ENV=development`), the application automatically generates OpenAPI documentation based on API usage. The express-oas-generator middleware captures API requests and responses to build the OpenAPI specification.

To access the API documentation:
1. Make sure the application is running in development mode
2. Visit [localhost:3000/api-docs](http://localhost:3000/api-docs) to view the Swagger UI
3. The OpenAPI specification is saved to `./public/api-docs/swagger.json`

To generate a comprehensive API specification, run the Playwright tests which will exercise various API endpoints:
```
bunx playwright test
```

This will populate the OpenAPI specification with all the API endpoints tested by the Playwright tests.

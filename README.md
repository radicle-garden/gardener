# Radicle Gardener

The API behind radicle.garden, the managed radicle service. This project uses [pnpm](https://pnpm.io/) and [tsx](https://tsx.is/).

This API performs the following tasks:
- Auth
- User Management
- Spinning up Radicle nodes on behalf of users

## Dev

0. `pnpm i`
1. Copy the `.env.example` file to `.env`.
2. `pnpm dev`
3. Visit [localhost:3000/login](http://localhost:3000/login) and click sign up to create an account.
4. Without credentials you won't receive an email to verify your account - instead manually run `sqlite3 ./storage/garden_app.sqlite "update user set email_verified=1"` to verify your account.
5. You can now sign in.

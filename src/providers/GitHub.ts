// import {App} from "octokit";
// import {createNodeMiddleware} from "@octokit/webhooks";
// import fs from "fs";
// import express from "express";
// import dbInstance from "./Database.ts";
//
// const appId = process.env.APP_ID;
// const webhookSecret = process.env.WEBHOOK_SECRET;
//
// async function setUpGitHubApp() {
//
//     const privateKeyPath = process.env.PRIVATE_KEY_PATH;
//     const privateKey = fs.readFileSync(privateKeyPath, "utf8");
//
//     const githubApp = new App({
//         appId: appId,
//         privateKey: privateKey,
//         webhooks: {
//             secret: webhookSecret
//         },
//     });
//     githubApp.webhooks.on("installation.created", handleInstallationCreated);
//
//     // This logs any errors that occur.
//     githubApp.webhooks.onError((error) => {
//         console.error(error);
//     });
//
//     // Mount GitHub webhook middleware
//     const webhookPath = "/api/webhook";
//     const webhookMiddleware = createNodeMiddleware(githubApp.webhooks, { path: webhookPath });
//
//     // app.use(webhookPath, (req: express.Request, res: express.Response, next) => {
//     //     (webhookMiddleware(req, res, next) as Promise<boolean>)
//     //         .then(() => {})
//     //         .catch(next);
//     // });
//
//
//     return githubApp;
// }
//
// let githubApp: App;
//
//
// async function handleInstallationCreated({payload}) {
//     // Print the payload.installation
//     console.log(`Received an installation event`);
//     console.log(JSON.stringify(payload.installation, null, 2));
//
//     const installation = payload.installation;
//
//
//     const acc = installation.account
//
//     try {
//         const upsertAccount = `
//         INSERT INTO github_accounts (
//             login, id, node_id, avatar_url, gravatar_id, url, html_url,
//             followers_url, following_url, gists_url, starred_url, subscriptions_url,
//             organizations_url, repos_url, events_url, received_events_url, type,
//             user_view_type, site_admin
//         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
//         ON CONFLICT(id) DO UPDATE SET
//                                       login = excluded.login,
//                                       node_id = excluded.node_id,
//                                       avatar_url = excluded.avatar_url,
//                                       gravatar_id = excluded.gravatar_id,
//                                       url = excluded.url,
//                                       html_url = excluded.html_url,
//                                       followers_url = excluded.followers_url,
//                                       following_url = excluded.following_url,
//                                       gists_url = excluded.gists_url,
//                                       starred_url = excluded.starred_url,
//                                       subscriptions_url = excluded.subscriptions_url,
//                                       organizations_url = excluded.organizations_url,
//                                       repos_url = excluded.repos_url,
//                                       events_url = excluded.events_url,
//                                       received_events_url = excluded.received_events_url,
//                                       type = excluded.type,
//                                       user_view_type = excluded.user_view_type,
//                                       site_admin = excluded.site_admin
//     `;
//
//         const upsert = await dbInstance().run(upsertAccount,
//             [
//                 acc.login,
//                 acc.id,
//                 acc.node_id,
//                 acc.avatar_url,
//                 acc.gravatar_id,
//                 acc.url,
//                 acc.html_url,
//                 acc.followers_url,
//                 acc.following_url,
//                 acc.gists_url,
//                 acc.starred_url,
//                 acc.subscriptions_url,
//                 acc.organizations_url,
//                 acc.repos_url,
//                 acc.events_url,
//                 acc.received_events_url,
//                 acc.type,
//                 acc.user_view_type,
//                 acc.site_admin ? 1 : 0
//
//             ]);
//
//         const account_id = upsert.lastID
//         console.log(`Stored account for ${acc.login}, rowid=${account_id}`);
//
//
//         try{
//             // Insert installation row
//             const insertInstallation = `
//           INSERT INTO github_app_installations (
//               id, app_id, client_id, account_id, raw_json
//           ) VALUES (?, ?, ?, ?, ?)
//       `;
//
//             await dbInstance().run(
//                 insertInstallation,
//                 [
//                     installation.id,
//                     installation.app_id,
//                     installation.client_id,
//                     account_id,
//                     JSON.stringify(acc)
//                 ]
//             );
//
//             console.log(`Stored installation for account: ${acc.login} (id=${installation.id})`);
//             const installationId = installation.id;
//
//
//             const radicle_identity = ''; //FIXME: need to find this.
//
//             try {
//
//                 // get repositories
//                 await githubApp.eachRepository({ installationId }, async ({repository }) => {
//                     console.log("Repository details:");
//                     console.log(JSON.stringify(repository, null, 2));
//
//                     try{
//                         await db.run(
//                             `INSERT INTO github_repositories (
//                   github_id,
//                   github_name,
//                   github_owner_login,
//                   github_owner_id,
//                   github_html_url,
//                   github_git_url,
//                   github_ssh_url,
//                   github_default_branch,
//                   github_description,
//                   github_visibility,
//                   is_stale,
//                   radicle_mirroring_identity_id
//               )
//                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//                             [
//                                 repository.id,
//                                 repository.name,
//                                 repository.owner.login,
//                                 repository.owner.id,
//                                 repository.html_url,
//                                 repository.git_url,
//                                 repository.ssh_url,
//                                 repository.default_branch,
//                                 repository.description,
//                                 repository.visibility,
//                                 true,
//                                 radicle_identity
//                             ]);
//
//                         console.info(`Linked github repository ${repository.owner.login}/${repository.name} to radicle identity: ${radicle_identity}`);
//
//                     } catch (repositoryInsertError) {
//                         console.error("Repository insert error:", repositoryInsertError.message);
//                     }
//
//
//                 });
//
//             } catch (cliError) {
//                 console.error("Error during CLI steps:", cliError.message || cliError);
//             }
//
//         } catch (instErr) {
//             console.error("Installation insert error:", instErr.message);
//         }
//     } catch (upsertError) {
//         console.error("GitHub Account upsert error:", upsertError.message);
//     }
//
// }
//
//
// app.get("/dashboard", requireAuth, (_req: express.Request, res: express.Response) => {
//     res.send("Welcome to your dashboard. You're logged in!");
// });
//
// app.get("/auth/github", (_req: express.Request, res: express.Response) => {
//     const clientId = process.env.CLIENT_ID;
//     const redirectUri = "https://f94a-109-178-188-252.ngrok-free.app/auth/callback";
//     const oauthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=read:user`;
//
//     res.redirect(oauthUrl);
// });
//
//
// app.get("/auth/callback", async (req: express.Request, res: express.Response): Promise<void> => {
//     const code = req.query.code;
//     const clientId = process.env.CLIENT_ID;
//     const clientSecret = process.env.CLIENT_SECRET;
//
//     console.log('Query Params:', req.query);  // This will print the full query string sent by GitHub
//
//
//     // Step 1: Exchange code for OAuth token
//     const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
//         method: "POST",
//         headers: {
//             "Accept": "application/json",
//             "Content-Type": "application/json"
//         },
//         body: JSON.stringify({
//             client_id: clientId,
//             client_secret: clientSecret,
//             code,
//         })
//     });
//
//     const tokenData = await tokenResponse.json();
//     const accessToken = tokenData.access_token;
//
//     console.debug("OAuth Token:", JSON.stringify(accessToken));
//     console.debug("OAuth Token:", accessToken);
//     req.session.token = accessToken;
//
//     // Step 2: Get user installations using the OAuth token
//     const installationsResponse = await fetch("https://api.github.com/user/installations", {
//         headers: {
//             Authorization: `token ${accessToken}`,
//             Accept: "application/vnd.github+json",
//         }
//     });
//     if (!installationsResponse.ok) {
//         throw new Error(`Failed to fetch installations: ${installationsResponse.status}`);
//     }
//
//     const installations = await installationsResponse.json();
//
//     console.debug(JSON.stringify(installations));
//
//     const userUrl = 'https://api.github.com/user';
//
//     // Send a GET request to GitHub to retrieve the user's info
//     const userResponse = await fetch(userUrl, {
//         method: 'GET',
//         headers: {
//             'Authorization': `Bearer ${accessToken}`,  // Authenticate with the access token
//             'Accept': 'application/json',  // Ensure the response is in JSON format
//         },
//     });
//
//     // Parse the user data from the response
//     const userData = await userResponse.json();
//
//     // Check if the user data was successfully retrieved
//     if (userData.message === 'Bad credentials') {
//         res.status(401).send('Invalid access token');
//     }
//
//     // Extract user information (you can save this in your session or database)
//     const { id: githubAccountId, login, name, email } = userData;
//
//     // Save the user's GitHub information to the session (or a database, if necessary)
//     req.session.githubAccountId = githubAccountId;
//     req.session.githubLogin = login;
//     req.session.githubName = name;
//     req.session.githubEmail = email;
//
//
//
//     // Step 3: Redirect user to installation page if not installed
//     if (installations.total_count === 0) {
//         res.redirect("https://github.com/apps/radicle-gardener/installations/new");
//     } else {
//
//         // Step 2: Use the access token to get the user's GitHub account information
//         // You can now use the GitHub account ID (githubAccountId) and other user info
//         console.log('GitHub Account ID:', githubAccountId);
//
//         res.redirect("/dashboard");
//     }
// });
//
//
// app.get("/repositories", requireAuth, async (req, res) => {
//     try {
//         const githubAccountId = req.session.githubAccountId;
//
//         console.debug('Retrieving repositories GitHub Account ID:', githubAccountId);
//
//         const repositories = await db.all(
//             `
//           SELECT *
//           FROM github_repositories
//           WHERE github_owner_id = ?
//       `,
//             [githubAccountId]
//         );
//
//         res.json({ repositories: repositories });
//     } catch (error) {
//         console.error('Error fetching repositories:', error);
//         res.status(500).json({ error: 'Failed to fetch repositories' });
//     }
// });

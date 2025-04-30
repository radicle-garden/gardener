// These are the dependencies for this file.
//
// You installed the `dotenv` and `octokit` modules earlier. The `@octokit/webhooks` is a dependency of the `octokit` module, so you don't need to install it separately. The `fs` and `http` dependencies are built-in Node.js modules.
import dotenv from "dotenv";
import {App} from "octokit";
import {createNodeMiddleware} from "@octokit/webhooks";
import fs from "fs";
import http from "http";
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import { exec } from "child_process";
import util from "util";
const execAsync = util.promisify(exec);
import { readFile, writeFile } from 'fs/promises';
import express from "express";
import { fileURLToPath } from "url";
import path from "path";
import fetch from "node-fetch";  // If you don't have it, install it: npm install node-fetch

import session from 'express-session';
import SQLiteStore from 'connect-sqlite3';

const SQLiteStoreSession = SQLiteStore(session);

// This reads your `.env` file and adds the variables from that file to the `process.env` object in Node.js.
dotenv.config();

// This assigns the values of your environment variables to local variables.
const appId = process.env.APP_ID;
const webhookSecret = process.env.WEBHOOK_SECRET;
const privateKeyPath = process.env.PRIVATE_KEY_PATH;
const profileStoragePath = process.env.PROFILE_STORAGE_PATH;
const databaseStoragePath = process.env.DATABASE_STORAGE_PATH;
const systemdUnitsPath = process.env.SYSTEMD_UNITS_PATH;


// This reads the contents of your private key file.
const privateKey = fs.readFileSync(privateKeyPath, "utf8");

// This creates a new instance of the Octokit App class.
const githubApp = new App({
  appId: appId,
  privateKey: privateKey,
  webhooks: {
    secret: webhookSecret
  },
});

function requireAuth(req, res, next) {
  if (req.session && req.session.token) {
    next(); // user is authenticated, proceed to the route
  } else {
    res.redirect("/"); // or show an error, or redirect to login
  }
}

async function writeTemplateToFile(templatePath, outputPath, data) {
  try {
    let template = await readFile(templatePath, 'utf8');

    for (const key in data) {
      const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
      template = template.replace(regex, data[key]);
    }

    await writeFile(outputPath, template, 'utf8');
    console.log('Quadlet file written successfully!');
  } catch (err) {
    console.error('Error:', err);
  }
}

async function handleInstallationCreated({payload}) {
  // Print the payload.installation
  console.log(`Received an installation event`);
  console.log(JSON.stringify(payload.installation, null, 2));

  const installation = payload.installation;


  const acc = installation.account


  const upsertAccount = `
    INSERT INTO github_accounts (
      login, id, node_id, avatar_url, gravatar_id, url, html_url,
      followers_url, following_url, gists_url, starred_url, subscriptions_url,
      organizations_url, repos_url, events_url, received_events_url, type,
      user_view_type, site_admin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      login = excluded.login,
      node_id = excluded.node_id,
      avatar_url = excluded.avatar_url,
      gravatar_id = excluded.gravatar_id,
      url = excluded.url,
      html_url = excluded.html_url,
      followers_url = excluded.followers_url,
      following_url = excluded.following_url,
      gists_url = excluded.gists_url,
      starred_url = excluded.starred_url,
      subscriptions_url = excluded.subscriptions_url,
      organizations_url = excluded.organizations_url,
      repos_url = excluded.repos_url,
      events_url = excluded.events_url,
      received_events_url = excluded.received_events_url,
      type = excluded.type,
      user_view_type = excluded.user_view_type,
      site_admin = excluded.site_admin
    `;

    await db.run(upsertAccount,
        [
          acc.login,
          acc.id,
          acc.node_id,
          acc.avatar_url,
          acc.gravatar_id,
          acc.url,
          acc.html_url,
          acc.followers_url,
          acc.following_url,
          acc.gists_url,
          acc.starred_url,
          acc.subscriptions_url,
          acc.organizations_url,
          acc.repos_url,
          acc.events_url,
          acc.received_events_url,
          acc.type,
          acc.user_view_type,
          acc.site_admin ? 1 : 0

      ],
      async function (accountErr) {
        if (accountErr) {
          console.error("GitHub account insert error:", accountErr.message);
          return;
        }

        console.log(`Stored account for ${acc.login}, rowid=${this.lastID}`);
        const account_id = this.lastID


        // Insert installation row
        const insertInstallation = `
          INSERT INTO github_app_installations (
            id, app_id, client_id, account_id, raw_json
          ) VALUES (?, ?, ?, ?, ?)
        `;

        await db.run(insertInstallation,
        [
          installation.id,
          installation.app_id,
          installation.client_id,
          account_id,
          JSON.stringify(acc)

        ],async function (instErr) {
            if (instErr) {
              console.error("Installation insert error:", instErr.message);
              return;
            }

            console.log(`Stored installation for account: ${acc.login} (id=${installation.id})`);
            const installationId = installation.id;


            const rad_home = profileStoragePath + `/radicle_${acc.login}`;
            const env = {
              ...process.env,
              RAD_PASSPHRASE: "",
              RAD_HOME: rad_home
            };

            try {

              console.log(`Creating radicle identity for ${acc.login}`);

              // Step 1: Create profile
              await execAsync(`rad auth --alias ${acc.login}`, { env });

              // Step 2: Read profile properties
              const { stdout: did } = await execAsync(`rad self --did`, { env });
              const { stdout: nid } = await execAsync(`rad self --nid`, { env });
              const { stdout: sshPublicKey } = await execAsync(`rad self --ssh-key`, { env });

              console.log(`Read profile attributes: ${did}, ${sshPublicKey}, ${nid} , for ${installationId}`);


              // Step 3: Save profile in database identity
              await db.run(
                `INSERT INTO radicle_identities (did, nid, ssh_public_key, github_account_id)
                 VALUES (?, ?, ?, ?)`,
                [did.trim(), nid.trim(), sshPublicKey.trim(), account_id],
                function (identityErr) {
                  if (identityErr) {
                    console.error("Identity insert error:", identityErr.message);
                    return;
                  }
                  console.info(`Linked radicle identity to github account =${account_id}`);
                  const radicle_identity = this.lastID;


                  // create radicle-node config file
                  writeTemplateToFile('./radicle-node_quadlet.container.template', systemdUnitsPath + `/${acc.login}.container`, {
                    rad_home: rad_home,
                    rad_user: acc.login,
                    rad_port: 7000 + Number(this.lastID)
                  });


                  // get repositories
                  githubApp.eachRepository({ installationId }, async ({ octokit, repository }) => {
                    console.log("Repository details:");
                    console.log(JSON.stringify(repository, null, 2));

                    db.run(
                      `INSERT INTO repositories (
                          github_id,
                          github_name,
                          github_owner_login,
                          github_owner_id,
                          github_html_url,
                          github_git_url,
                          github_ssh_url,
                          github_default_branch,
                          github_description,
                          github_visibility,
                          is_stale,
                          radicle_mirroring_identity_id
                      )
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                      [
                        repository.id,
                        repository.name,
                        repository.owner.login,
                        repository.owner.id,
                        repository.html_url,
                        repository.git_url,
                        repository.ssh_url,
                        repository.default_branch,
                        repository.description,
                        repository.visibility,
                        true,
                        radicle_identity
                      ],
                      function (identityErr) {
                        if (identityErr) {
                          console.error("Repository insert error:", identityErr.message);
                          return;
                        }
                        console.log(`Linked github repository ${repository.owner.login}/${repository.name} to radicle identity: ${radicle_identity}`);

                      });

                  });







                }
              );
            } catch (cliError) {
              console.error("Error during CLI steps:", cliError.message || cliError);
            }
        });
      });
}

githubApp.webhooks.on("installation.created", handleInstallationCreated);

// This logs any errors that occur.
githubApp.webhooks.onError((error) => {
  if (error.name === "AggregateError") {
    console.error(`Error processing request: ${error.event}`);
  } else {
    console.error(error);
  }
});

const port = process.env.PORT || 3000;
const host = '0.0.0.0';
const webhookPath = "/api/webhook";
const localWebhookUrl = `http://${host}:${port}${webhookPath}`;

// const db = new sqlite3.Database(databaseStoragePath + "github_app.sqlite", sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE);
const db = await open({
  filename: databaseStoragePath + "github_app.sqlite",
  driver: sqlite3.Database

});
await db.run("PRAGMA foreign_keys = ON");
await db.run(`
      CREATE TABLE IF NOT EXISTS github_app_installations (
                                                   id INTEGER PRIMARY KEY,
                                                   app_id INTEGER, 
                                                   client_id INTEGER, 
                                                   account_id INTEGER,
                                                   raw_json TEXT,
                                                   FOREIGN KEY (account_id) REFERENCES github_accounts(id)
      )
`);

await db.run(`
      CREATE TABLE IF NOT EXISTS github_accounts (
                                                     login TEXT,
                                                     id INTEGER PRIMARY KEY,
                                                     node_id TEXT,
                                                     avatar_url TEXT,
                                                     gravatar_id TEXT,
                                                     url TEXT,
                                                     html_url TEXT,
                                                     followers_url TEXT,
                                                     following_url TEXT,
                                                     gists_url TEXT,
                                                     starred_url TEXT,
                                                     subscriptions_url TEXT,
                                                     organizations_url TEXT,
                                                     repos_url TEXT,
                                                     events_url TEXT,
                                                     received_events_url TEXT,
                                                     type TEXT,
                                                     user_view_type TEXT,
                                                     site_admin BOOLEAN,
                                                     radicle_identity_id INTEGER,
                                                     radicle_identity_verified BOOLEAN
      )
`);
await db.run(`
      CREATE TABLE IF NOT EXISTS radicle_identities (
                                                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                        did TEXT,
                                                        nid TEXT,
                                                        ssh_public_key TEXT,
                                                        github_account_id INTEGER,
                                                        FOREIGN KEY (github_account_id) REFERENCES github_accounts(id)
          )
`);

await db.run(`
      CREATE TABLE IF NOT EXISTS repositories (
                                                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                        github_id INTEGER,
                                                        github_name TEXT,
                                                        github_owner_login TEXT,
                                                        github_owner_id INTEGER,
                                                        github_html_url TEXT,
                                                        github_git_url TEXT,
                                                        github_ssh_url TEXT,
                                                        github_default_branch TEXT,
                                                        github_description TEXT,
                                                        github_visibility TEXT,
                                                        radicle_repository_id TEXT,
                                                        radicle_mirroring_identity_id INTEGER,
                                                        is_stale BOOLEAN,
                                                        last_updated_at TIMESTAMP,
                                                        FOREIGN KEY (radicle_mirroring_identity_id) REFERENCES radicle_identities(id)
      )
`);


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Express app
const app = express();

// Set EJS as the view engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(session({
  store: new SQLiteStoreSession({
    db: 'github_app_sessions.sqlite',
    dir: databaseStoragePath,
  }),
  secret: process.env.SESSION_SECRET || 'default_secret_change_me',
  resave: false,
  saveUninitialized: false,
}));

// Serve index.ejs at root route
app.get("/", (req, res) => {
  res.render("index");
});

app.get("/dashboard", requireAuth, (req, res) => {
  res.send("Welcome to your dashboard. You're logged in!");
});

app.get("/auth/github", (req, res) => {
  const clientId = process.env.CLIENT_ID;
  const redirectUri = "https://f94a-109-178-188-252.ngrok-free.app/auth/callback";
  const oauthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=read:user`;

  res.redirect(oauthUrl);
});


app.get("/auth/callback", async (req, res) => {
  const code = req.query.code;
  const clientId = process.env.CLIENT_ID;
  const clientSecret = process.env.CLIENT_SECRET;

  console.log('Query Params:', req.query);  // This will print the full query string sent by GitHub


  // Step 1: Exchange code for OAuth token
  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
    })
  });

  const tokenData = await tokenResponse.json();
  const accessToken = tokenData.access_token;

  console.debug("OAuth Token:", JSON.stringify(accessToken));
  console.debug("OAuth Token:", accessToken);
  req.session.token = accessToken;

  // Step 2: Get user installations using the OAuth token
  const installationsResponse = await fetch("https://api.github.com/user/installations", {
    headers: {
      Authorization: `token ${accessToken}`,
      Accept: "application/vnd.github+json",
    }
  });
  if (!installationsResponse.ok) {
    throw new Error(`Failed to fetch installations: ${installationsRes.status}`);
  }

  const installations = await installationsResponse.json();

  console.debug(JSON.stringify(installations));

  // Step 3: Redirect user to installation page if not installed
  if (installations.total_count === 0) {
    res.redirect("https://github.com/apps/radicle-gardener/installations/new");
  } else {

    // Step 2: Use the access token to get the user's GitHub account information
    const userUrl = 'https://api.github.com/user';

    // Send a GET request to GitHub to retrieve the user's info
    const userResponse = await fetch(userUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,  // Authenticate with the access token
        'Accept': 'application/json',  // Ensure the response is in JSON format
      },
    });

    // Parse the user data from the response
    const userData = await userResponse.json();

    // Check if the user data was successfully retrieved
    if (userData.message === 'Bad credentials') {
      return res.status(401).send('Invalid access token');
    }

    // Extract user information (you can save this in your session or database)
    const { id: githubAccountId, login, name, email } = userData;

    // Save the user's GitHub information to the session (or a database, if necessary)
    req.session.githubAccountId = githubAccountId;
    req.session.githubLogin = login;
    req.session.githubName = name;
    req.session.githubEmail = email;

    // You can now use the GitHub account ID (githubAccountId) and other user info
    console.log('GitHub Account ID:', githubAccountId);

    res.redirect("/dashboard");
  }
});


app.get("/repositories", requireAuth, async (req, res) => {
  try {
    const githubAccountId = req.session.githubAccountId;

    console.debug('Retrieving repositories GitHub Account ID:', githubAccountId);

    const repositories = await db.all(
      `
      SELECT *
      FROM repositories
      WHERE github_owner_id = ?
      `,
      [githubAccountId]
    );

    res.json({ repositories: repositories });
  } catch (error) {
    console.error('Error fetching repositories:', error);
    res.status(500).json({ error: 'Failed to fetch repositories' });
  }
});



app.get("/me", requireAuth, async (req, res) => {
  try {
    const response = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `token ${req.session.token}`,
        Accept: "application/vnd.github+json"
      }
    });

    if (!response.ok) {
      throw new Error(`GitHub API error: ${response.status}`);
    }

    const userData = await response.json();
    res.json(userData);
  } catch (err) {
    console.error("Failed to fetch GitHub user:", err);
    res.status(500).send("Failed to fetch GitHub user info.");
  }
});


app.get("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Failed to destroy session:", err);
    }
    res.redirect("/"); // or show a "logged out" page
  });
});


// Mount GitHub webhook middleware
const webhookMiddleware = createNodeMiddleware(githubApp.webhooks, { path: webhookPath });

app.post(webhookPath, webhookMiddleware);

// Start server
app.listen(port, host, () => {
  console.log(`Server is listening at http://${host}:${port}`);
  console.log(`Webhook endpoint available at http://${host}:${port}${webhookPath}`);
});

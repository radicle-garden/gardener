#!/usr/bin/ts-node

// These are the dependencies for this file.
import dotenv from "dotenv";
import {App} from "octokit";
import {createNodeMiddleware} from "@octokit/webhooks";
import fs from "fs";
import { open } from 'sqlite';
import { exec } from "child_process";
import util from "util";
const execAsync = util.promisify(exec);
import { readFile, writeFile } from 'fs/promises';
// import express, {NextFunction, Request, Response} from "express";
import express from 'express';

// import { fileURLToPath } from "url";
// import path from "path";
import fetch from "node-fetch";  // If you don't have it, install it: npm install node-fetch

import session from 'express-session';
import SQLiteStore from 'connect-sqlite3';
import sqlite3 from "sqlite3";

const SQLiteStoreSession = SQLiteStore(session);

// This reads your `.env` file and adds the variables from that file to the `process.env` object in Node.js.
dotenv.config();

// This assigns the values of your environment variables to local variables.
const appId = process.env.APP_ID;
const webhookSecret = process.env.WEBHOOK_SECRET;
const profileStoragePath = process.env.PROFILE_STORAGE_PATH;
const databaseStoragePath = process.env.DATABASE_STORAGE_PATH;
const systemdUnitsPath = process.env.SYSTEMD_UNITS_PATH;

let githubApp: App;

// This reads the contents of your private key file.
async function setUpGitHubApp() {

    const privateKeyPath = process.env.PRIVATE_KEY_PATH;
    const privateKey = fs.readFileSync(privateKeyPath, "utf8");

    const githubApp = new App({
        appId: appId,
        privateKey: privateKey,
        webhooks: {
            secret: webhookSecret
        },
    });
    githubApp.webhooks.on("installation.created", handleInstallationCreated);

    // This logs any errors that occur.
    githubApp.webhooks.onError((error) => {
        console.error(error);
    });

    // Mount GitHub webhook middleware
    const webhookMiddleware = createNodeMiddleware(githubApp.webhooks, { path: webhookPath });

    app.use(webhookPath, (req: express.Request, res: express.Response, next) => {
        (webhookMiddleware(req, res, next) as Promise<boolean>)
            .then(() => {})
            .catch(next);
    });


    return githubApp;
}


function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (req.session && req.session.token) {
    next(); // user is authenticated, proceed to the route
  } else {
    res.redirect("/");
  }
}

async function writeTemplateToFile(templatePath: fs.PathLike, outputPath: fs.PathLike, data: { [x: string]: string;}) {
  try {
    let template = await readFile(templatePath, 'utf8');

    for (const key in data) {
      const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
      template = template.replace(regex, data[key]);
    }

    await writeFile(outputPath, template, 'utf8');
    console.debug('Quadlet file written successfully!');
    return { success: true };
  } catch (err) {
    console.error('Error writing quadlet template:', err);
    return { success: false, error: err };
  }
}

async function handleInstallationCreated({payload}) {
  // Print the payload.installation
  console.log(`Received an installation event`);
  console.log(JSON.stringify(payload.installation, null, 2));

  const installation = payload.installation;


  const acc = installation.account

  try {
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

    const upsert = await db.run(upsertAccount,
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

      ]);

    const account_id = upsert.lastID
    console.log(`Stored account for ${acc.login}, rowid=${account_id}`);


    try{
      // Insert installation row
      const insertInstallation = `
          INSERT INTO github_app_installations (
              id, app_id, client_id, account_id, raw_json
          ) VALUES (?, ?, ?, ?, ?)
      `;

      await db.run(
        insertInstallation,
        [
          installation.id,
          installation.app_id,
          installation.client_id,
          account_id,
          JSON.stringify(acc)
        ]
      );

      console.log(`Stored installation for account: ${acc.login} (id=${installation.id})`);
      const installationId = installation.id;


      const radicle_identity = ''; //FIXME: need to find this.

      try {

        // get repositories
        await githubApp.eachRepository({ installationId }, async ({repository }) => {
          console.log("Repository details:");
          console.log(JSON.stringify(repository, null, 2));

          try{
            await db.run(
              `INSERT INTO github_repositories (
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
              ]);

            console.info(`Linked github repository ${repository.owner.login}/${repository.name} to radicle identity: ${radicle_identity}`);

          } catch (repositoryInsertError) {
            console.error("Repository insert error:", repositoryInsertError.message);
          }


        });

      } catch (cliError) {
        console.error("Error during CLI steps:", cliError.message || cliError);
      }

    } catch (instErr) {
      console.error("Installation insert error:", instErr.message);
    }
  } catch (upsertError) {
    console.error("GitHub Account upsert error:", upsertError.message);
  }

}


const port : string = process.env.PORT || "3000";
const host = '0.0.0.0';
const webhookPath = "/api/webhook";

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
                                                      node_id TEXT UNIQUE,
                                                      ssh_public_key TEXT,
                                                      alias TEXT,
                                                      user_id INTEGER,
                                                      deleted BOOLEAN,
                                                      FOREIGN KEY (user_id) REFERENCES users(id)
    )
`);

await db.run(`
    CREATE TABLE IF NOT EXISTS users (
                                         id INTEGER PRIMARY KEY AUTOINCREMENT,
                                         email TEXT,
                                         password_hash TEXT,
                                         github_account_id INTEGER,
                                         deleted BOOLEAN,
                                         FOREIGN KEY (github_account_id) REFERENCES github_accounts(id)
    )
`);

await db.run(`
    CREATE TABLE IF NOT EXISTS github_repositories (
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

await db.run(`
    CREATE TABLE IF NOT EXISTS seeded_repositories (
                                                       id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                       repository_id TEXT,
                                                       node_id TEXT REFERENCES radicle_identities(node_id),
                                                       seeding BOOLEAN,
                                                       seeding_start TIMESTAMP,
                                                       seeding_end TIMESTAMP
    )
`);



// Express app
const app = express();

// Set EJS as the view engine
// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);
// app.set("view engine", "ejs");
// app.set("views", path.join(__dirname, "views"));

app.use(session({
  store: new SQLiteStoreSession({
    db: 'github_app_sessions.sqlite',
    dir: databaseStoragePath,
  }) as session.Store,
  secret: process.env.SESSION_SECRET || 'default_secret_change_me',
  resave: false,
  saveUninitialized: false,
}));

// Serve index.ejs at root route
// app.get("/", (_req, res) => {
//   res.render("index");
// });

app.get("/dashboard", requireAuth, (_req: express.Request, res: express.Response) => {
  res.send("Welcome to your dashboard. You're logged in!");
});

app.get("/auth/github", (_req: express.Request, res: express.Response) => {
  const clientId = process.env.CLIENT_ID;
  const redirectUri = "https://f94a-109-178-188-252.ngrok-free.app/auth/callback";
  const oauthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=read:user`;

  res.redirect(oauthUrl);
});


app.get("/auth/callback", async (req: express.Request, res: express.Response): Promise<void> => {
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
    throw new Error(`Failed to fetch installations: ${installationsResponse.status}`);
  }

  const installations = await installationsResponse.json();

  console.debug(JSON.stringify(installations));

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
    res.status(401).send('Invalid access token');
  }

  // Extract user information (you can save this in your session or database)
  const { id: githubAccountId, login, name, email } = userData;

  // Save the user's GitHub information to the session (or a database, if necessary)
  req.session.githubAccountId = githubAccountId;
  req.session.githubLogin = login;
  req.session.githubName = name;
  req.session.githubEmail = email;



  // Step 3: Redirect user to installation page if not installed
  if (installations.total_count === 0) {
    res.redirect("https://github.com/apps/radicle-gardener/installations/new");
  } else {

    // Step 2: Use the access token to get the user's GitHub account information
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
          FROM github_repositories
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

    if (response.ok) {
      const userData = await response.json();
      res.json(userData);
    }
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


async function createNode(alias: string, user_id: number,) {
  const rad_home = profileStoragePath + `/radicle_${alias}`;
    const rad_binary = process.env.RAD_BINARY_PATH || 'rad';

    const env = {
    ...process.env,
    RAD_PASSPHRASE: "",
    RAD_HOME: rad_home
  };

  try {

    console.debug(`Creating radicle identity for ${alias}`);

    await execAsync(`${rad_binary} auth --alias ${alias}`, {env});

    const {stdout: did} = await execAsync(`${rad_binary} self --did`, {env});
    const {stdout: node_id} = await execAsync(`${rad_binary} self --nid`, {env});
    const {stdout: sshPublicKey} = await execAsync(`${rad_binary} self --ssh-key`, {env});

    console.info(`Created a new profile! DID: ${did}, Public Key: ${sshPublicKey}, Node ID: ${node_id}`);


    try {
      const identity = await db.run(
        `INSERT INTO radicle_identities
             (did, node_id, ssh_public_key, alias, user_id)
         VALUES
             (?, ?, ?, ?, ?)`,
        [did.trim(), node_id.trim(), sshPublicKey.trim(), alias, user_id]
      );


      const radicle_identity = identity.lastID;
      const rad_port = String(7000 + Number(radicle_identity))


      // create radicle-node config file
      const template = await writeTemplateToFile('./radicle-node_quadlet.container.template', systemdUnitsPath + `/${alias}.container`, {
        rad_home: rad_home,
        rad_user: alias,
        rad_port: rad_port
      });

      if (!template.success) {
        return template;
      }

      return {
        success: true,
        radicle_identity_id: radicle_identity,
        rad_home: rad_home,
        rad_port: rad_port,
        did: did.trim(),
        node_id: node_id.trim(),
        user_id: user_id,
        ssh_public_key: sshPublicKey.trim()
      };


    } catch (identityErr) {
      return { success: false, error: "Identity insert error:" + identityErr.message || identityErr};
    }

  } catch (cliError) {
    return { success: false, error: "Error during CLI steps:" + cliError.message || cliError};
  }
}

async function deleteNode(node_id: string) {
    try {
        const identity = await db.get(
            `SELECT *
             FROM radicle_identities
             WHERE node_id = ?`,
            [node_id]
        );

        if (!identity) {
            return {success: false, error: `No node found with node_id: ${node_id}`, statusCode: 404};
        }

        // Delete systemd container file
        const quadletFile = `${systemdUnitsPath}/${identity.alias}.container`;
        try {
            fs.unlinkSync(quadletFile);
        } catch (err) {
            console.warn(`Failed to delete quadlet file: ${quadletFile}`, err);
            return {success: false, error: `Failed to stop radicle node ${node_id}`, statusCode: 500};
        }

        // Update database
        await db.run(
            `UPDATE radicle_identities
             SET deleted = true
             WHERE node_id = ?`,
            [node_id]
        );
        const message = `Successfully deleted node with node_id: ${node_id}`
        console.info(message);

        return {
            success: true,
            message: message
        };

    } catch (error) {
        console.error("Error deleting node:", error);
        return {success: false, error: `Internal Error deleting node: ${node_id}`, statusCode: 500};
    }
}

async function createUser(email: string, password_hash: string) {

  try {

    const insertUser = `
        INSERT INTO users (
            email, password_hash
        ) VALUES (?, ?)
    `;

    const user = await db.run(
      insertUser,
      [
        email,
        password_hash
      ]
    );
    const user_id = user.lastID;

    console.info(`New user: ${email} signed up with id: ${user_id}`);
    return { success: true, user_id: user_id };
  } catch (instErr) {
    console.error("User insert error:", instErr.message);
    return { success: false, error: "User insert error:" + instErr.message };

  }


}
async function changeSeedingPolicy(action: string, nodeId: string, repositoryId: string, fetchNode?: string, seedingScope?: string) {
    try {
        // Look up node information
        const node = await db.get(
            `SELECT *
             FROM radicle_identities
             WHERE node_id = ?
               AND deleted IS NOT true`,
            [nodeId]
        );

        if (!node) {
            return {
                success: false,
                error: `No active node found with node_id: ${nodeId}`,
                statusCode: 404
            };
        }

        const rad_home = profileStoragePath + `/radicle_${node.alias}`;
        const rad_binary = process.env.RAD_BINARY_PATH || 'rad';

        const env = {
            ...process.env,
            RAD_PASSPHRASE: "",
            RAD_HOME: rad_home
        };

        try {

            console.debug(`${action}ing repository ${repositoryId} by node ${nodeId}`);

            const fetchOption = fetchNode ? `--from ${fetchNode}` : '';
            const scopeOption = seedingScope ? `--scope ${seedingScope}` : '';

            const {stdout: output} = await execAsync(`${rad_binary} ${action} ${repositoryId} ${fetchOption} ${scopeOption}`, {env});

            console.debug(`${action}ing output: ${output}`);

            try{

                if (action == "seed") {

                    const result = await db.run(
                        `INSERT INTO seeded_repositories(repository_id,
                                                         node_id,
                                                         seeding,
                                                         seeding_start)
                         VALUES (?, ?, ?, datetime('now'))`,
                        [repositoryId, nodeId, true]
                    );

                    return {
                        success: true,
                        message: `${action} action succeeded for repository ${repositoryId} by node ${nodeId}`,
                        seeding_id: result.lastID
                    };
                } else {
                    await db.run(
                        `UPDATE seeded_repositories SET seeding = false, seeding_end = datetime('now')
                         WHERE repository_id = ? AND node_id = ? AND seeding = true`,
                        [repositoryId, nodeId]
                    );

                    return {
                        success: true,
                        message: `${action} action succeeded for repository ${repositoryId} by node ${nodeId}`,
                    };
                }

            } catch (dbError) {
                console.error(`Failed to insert repository ${action} action into database:`, dbError.message || dbError);
                return {
                    success: false,
                    error: `Failed to insert repository ${action} action for ${repositoryId} by node ${nodeId} into database`,
                    statusCode: 500
                };
            }

        } catch (cliError) {
            console.error(`Failed to execute ${action} command:`, cliError.message || cliError);
            return {
                success: false,
                error: `Failed to execute ${action} command for repository ${repositoryId} by node ${nodeId}`,
                statusCode: 500
            };
        }

    } catch (error) {
        console.error(`Error starting repository ${action}: couldn't look up node`, error);
        return {
            success: false,
            error: `Failed to start repository ${action}: ${repositoryId} by node ${nodeId}`,
            statusCode: 500
        };
    }
}

app.post("/users", async (req: express.Request, res: express.Response): Promise<void> => {
  const userResult = await createUser(String(req.query.email), String(req.query.password));
  if (!userResult.success){
    res.status(500).send(userResult);
    return;
  }
  req.session.userId = userResult.user_id;
  res.status(200).json(userResult);
});

app.post("/nodes", async (req: express.Request, res: express.Response) => {
  const nodeResult = await createNode(String(req.query.alias), Number(req.session.userId));
  if (!nodeResult.success){
      res.status(500).send(nodeResult);
      return;
  }
  res.status(200).json(nodeResult);
});

app.delete(`/nodes/:nodeId`, async (req: express.Request, res: express.Response) => {
    
    const nodeResult = await deleteNode(req.params.nodeId);
    if (!nodeResult.success){
        res.status(nodeResult.statusCode).send(nodeResult);
        return;
    }
    res.status(200).json(nodeResult);

});

app.post("/nodes/:nodeId/seeding/:repositoryId", async (req: express.Request, res: express.Response) => {
    const seedResult = await changeSeedingPolicy("seed", req.params.nodeId as string, req.params.repositoryId as string, req.query.from as string, req.query.scope as string);
    if (!seedResult.success){
        res.status(seedResult.statusCode).send(seedResult);
        return;
    }
    res.status(200).json(seedResult);
});

app.delete("/nodes/:nodeId/seeding/:repositoryId", async (req: express.Request, res: express.Response) => {
    const unseedResult = await changeSeedingPolicy("unseed", req.params.nodeId as string, req.params.repositoryId as string);
    if (!unseedResult.success){
        res.status(unseedResult.statusCode).send(unseedResult);
        return;
    }
    res.status(200).json(unseedResult);
});


// Start server
app.listen(Number(port), host, () => {
  console.log(`Server is listening at http://${host}:${port}`);
  console.log(`Webhook endpoint available at http://${host}:${port}${webhookPath}`);
});

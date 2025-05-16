#!/usr/bin/ts-node

// These are the dependencies for this file.
import dotenv from "dotenv";
// import express, {NextFunction, Request, Response} from "express";
import Express from "./providers/Express.ts";
import Database from "./providers/Database.ts";
import dbInstance from "./providers/Database.ts";
import Config from "./providers/Config.ts";



// This assigns the values of your environment variables to local variables.

// Set EJS as the view engine
// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);
// app.set("view engine", "ejs");
// app.set("views", path.join(__dirname, "views"));


// Serve index.ejs at root route
// app.get("/", (_req, res) => {
//   res.render("index");
// });







function loadConfiguration (): void {
    console.info('Configuration Loading...');
    Config.init(Express.express);
}

    // Loads your Server
function loadServer (): void {
    console.info('Server Starting...');
    Express.init();
}

    // Loads the Database Pool
async function loadDatabase(): Promise<void> {
    console.info('Database Loading...');
    await dbInstance()
}


loadConfiguration();
await loadDatabase();
loadServer();
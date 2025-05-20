#!/usr/bin/ts-node

// These are the dependencies for this file.
// import express, {NextFunction, Request, Response} from "express";
import Config from "./providers/Config.ts";
import Express from "./providers/Express.ts";
import "reflect-metadata"
import {AppDataSource} from "./providers/Database.ts";
import logger from "./middleware/Log"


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
    logger.info('Configuration Loading...');
    Config.init(Express.express);
}

    // Loads your Server
function loadServer (): void {
    logger.info('Server Starting...');
    Express.init();
}

    // Loads the Database Pool
function loadDatabase() {
    logger.info('Database Loading...');
    AppDataSource.initialize()
        .then(() => {
            logger.info("Data Source has been initialized!")
            AppDataSource.synchronize(false).then(() => {
                logger.info("Data Source has been synchronised!")
            }).catch((err) => {
                logger.error("Error during Data Source synchronization", err)
            })
        })
        .catch((err) => {
            logger.error("Error during Data Source initialization", err)
        })

}


loadConfiguration();
loadDatabase();
loadServer();
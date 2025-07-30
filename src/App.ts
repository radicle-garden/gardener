#!/usr/bin/ts-node

// These are the dependencies for this file.
// import express, {NextFunction, Request, Response} from "express";
import Config from "./providers/Config.ts";
import Express from "./providers/Express.ts";
import "reflect-metadata"
import {AppDataSource, WebhooksDataSource} from "./providers/Database.ts";
import logger from "./middleware/Log"
import Email from "./providers/Email.ts";


// This assigns the values of your environment variables to local variables.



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

    WebhooksDataSource.initialize()
        .then(() => {
            logger.info("Webhooks Data Source has been initialized!")
            WebhooksDataSource.synchronize(false).then(() => {
                logger.info("Webhooks Data Source has been synchronised!")
            }).catch((err) => {
                logger.error("Error during Webhooks Data Source synchronization", err)
            })
        })
        .catch((err) => {
            logger.error("Error during Webhooks Data Source initialization", err)
        })

}


loadConfiguration();
loadDatabase();
loadServer();
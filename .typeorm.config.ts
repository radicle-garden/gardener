import { DataSource } from "typeorm";
import {Node} from "./src/entity/Node";
import {SeededRadicleRepository} from "./src/entity/SeededRadicleRepository";
import {PinnedRadicleRepository} from "./src/entity/PinnedRadicleRepository";
import {User} from "./src/entity/User";

export default new DataSource({
    type: "sqlite",
    database: "./garden_app.sqlite",
    synchronize: false,
    migrations: ['src/db/app/migrations/*{.ts,.js}'],
    migrationsTableName: "migrations",
    entities: [
        Node,
        SeededRadicleRepository,
        PinnedRadicleRepository,
        User
    ],
});
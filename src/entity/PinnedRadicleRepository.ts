import {Entity, PrimaryGeneratedColumn, Column, BaseEntity, ManyToOne, Timestamp} from "typeorm"
import { Node } from "./Node"
import {IsString} from "class-validator";

@Entity()
export class PinnedRadicleRepository extends BaseEntity {
    @PrimaryGeneratedColumn()
    id: number

    @Column("text")
    @IsString()
    repository_id: string

    @ManyToOne(() => Node,(node) => node.pinnedRepositories, {createForeignKeyConstraints:true})
    node: Node

}

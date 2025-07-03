import { base58btc } from 'multiformats/bases/base58';
import { Buffer } from 'buffer';
import {Entity, PrimaryGeneratedColumn, Column, BaseEntity, OneToMany, ManyToOne} from "typeorm"
import logger from "../middleware/Log"
import {IsDate} from "class-validator";
import Config from "../providers/Config.ts";
import {IUser, User} from "./User.ts";
import type {SeededRadicleRepository} from "./SeededRadicleRepository.ts";
import type {PinnedRadicleRepository} from "./PinnedRadicleRepository.ts";

export interface INode {
    node_id: string;
    did: string;
    alias: string
    ssh_public_key: string;
    external: boolean;
    connect_address: string;
}


@Entity()
export class Node extends BaseEntity implements INode{
    @PrimaryGeneratedColumn()
    id: number

    @Column("text")
    did: string;

    @Column("text")
    alias: string;

    @Column("text")
    ssh_public_key: string;

    @Column("text", { unique:true })
    node_id: string;

    @ManyToOne("User", "nodes", {createForeignKeyConstraints:true})
    user: User;

    @OneToMany("SeededRadicleRepository", "node")
    seededRepositories: SeededRadicleRepository[]

    @OneToMany("PinnedRadicleRepository", "node", {
        cascade: true,
    })
    pinnedRepositories: PinnedRadicleRepository[]

    @Column("date", { default: () => "datetime('now')"})
    @IsDate()
    created_at: Date;

    @Column("boolean", {default: false})
    deleted: boolean;

    @Column("boolean", {default: false})
    external: boolean;

    @Column("text", {nullable: true})
    connect_address: string;

    constructor(node_id: string, alias: string, user?: User, deleted?: boolean) {

        super();
        this.node_id = node_id;
        this.did = `did:key:${node_id}`;
        this.alias = alias;
        this.ssh_public_key = this.extractSshPublicKeyFromDid();
        this.user = user;
        this.deleted = deleted;
    }

    public getRadHome(){
        if (this.id){
            return Config.config().profileStoragePath + `/node${this.padIdIfNecessary(this.id)}`;
        }
    }

    private padIdIfNecessary(id: number): string{
        if (id && id.toString().length < 2){
            return "0"+id.toString()
        }
        return id.toString()
    }

    private extractSshPublicKeyFromDid(): string {
        if(!this.node_id){
            return "";
        }
        const decoded = base58btc.decode(this.node_id);

        // Ed25519 multicodec prefix: 0xed 0x01
        const ED25519_PREFIX = Uint8Array.from([0xed, 0x01]);
        const prefixLen = ED25519_PREFIX.length;

        const prefix = decoded.slice(0, prefixLen);
        if (!prefix.every((byte, i) => byte === ED25519_PREFIX[i])) {
            throw new Error('Unsupported key type or invalid prefix');
        }

        const keyBytes = decoded.slice(prefixLen);

        return this.encodeSshEd25519(keyBytes);
    }

    private encodeSshEd25519(publicKey: Uint8Array): string {
        const keyType = 'ssh-ed25519';

        const writeSshString = (data: string | Uint8Array): Buffer => {
            const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);
            const len = Buffer.alloc(4);
            len.writeUInt32BE(buf.length, 0);
            return Buffer.concat([len, buf]);
        };

        const sshBuf = Buffer.concat([
            writeSshString(keyType),
            writeSshString(publicKey),
        ]);

        return `${keyType} ${sshBuf.toString('base64')}`;
    }

    public publicNodeInfo(): INode{
        return {
            node_id: this.node_id,
            did: this.did,
            alias: this.alias,
            ssh_public_key: this.ssh_public_key,
            external: this.external,
            connect_address: (this.external) ? `` : this.connect_address
        }
    }

}

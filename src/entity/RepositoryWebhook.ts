import {Entity, PrimaryGeneratedColumn, Column, BaseEntity, OneToMany, ManyToOne} from "typeorm"
import {IsDate, IsUrl} from "class-validator";
import {INode} from "./Node.ts";

export interface IWebhook {
    repo_id: string;
    url: string;
    content_type: string;
    triggers: string;
    created_at: Date;
}

@Entity()
export class Webhook extends BaseEntity implements IWebhook{
    @PrimaryGeneratedColumn()
    id: number

    @Column("text")
    repo_id: string;

    @Column("text")
    @IsUrl()
    url: string;

    @Column("text", { nullable: true })
    content_type: string;

    @Column("text", { nullable: true })
    secret: string;

    @Column("text", { nullable: true })
    triggers: string;


    // @ManyToOne("Repository", "webhooks", {createForeignKeyConstraints:true})
    // repository: Repository;

    @Column("date", { default: () => "datetime('now')"})
    @IsDate()
    created_at: Date;

    @Column("boolean", {default: false})
    deleted: boolean;

    constructor(repo_id: string, url: string, secret: string, content_type: string, triggers: string, deleted?: boolean) {
        super();
        this.repo_id = repo_id;
        this.url = url;
        this.secret = secret;
        this.content_type = content_type;
        this.triggers = triggers;
        this.deleted = deleted;
    }

    public publicWebhookInfo(): IWebhook{
        return {
            repo_id: this.repo_id,
            url: this.url,
            content_type: this.content_type,
            triggers: this.triggers,
            created_at: this.created_at,
        }
    }

}

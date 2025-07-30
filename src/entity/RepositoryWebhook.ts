import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    BaseEntity,
    OneToMany,
    ManyToOne,
    Generated,
    CreateDateColumn, DeleteDateColumn
} from "typeorm"
import {IsInt, IsUrl} from "class-validator";
import {User} from "./User.ts";

export interface IWebhook {
    repo_id: string;
    url: string;
    content_type: string;
    triggers: string;
    created_date: Date;
    uuid: string;
}

@Entity("webhooks")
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

    @Column("json", { nullable: true })
    triggers: string;

    @Column()
    @Generated("uuid")
    uuid: string

    @Column()
    @IsInt()
    user_id: number;

    @CreateDateColumn()
    created_date: Date

    @DeleteDateColumn()
    deleted_date: Date

    // @ManyToOne("Repository", "webhooks", {createForeignKeyConstraints:true})
    // repository: Repository;

    constructor(repo_id: string, url: string, secret: string, content_type: string, triggers: string , user_id: number) {
        super();
        this.repo_id = repo_id;
        this.url = url;
        this.secret = secret;
        this.content_type = content_type;
        this.triggers = triggers;
        this.user_id = user_id;
    }

    public publicWebhookInfo(): IWebhook{
        return {
            repo_id: this.repo_id,
            url: this.url,
            content_type: this.content_type,
            triggers: this.triggers,
            created_date: this.created_date,
            uuid: this.uuid
        }
    }

}

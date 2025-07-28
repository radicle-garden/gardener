import bcrypt from "bcrypt";
import { IsBoolean, IsEmail, IsString, Matches } from "class-validator";
import {
  BaseEntity,
  Column,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from "typeorm";

import type { INode, Node } from "./Node";

export interface IUser {
  handle: string;
  nodes: INode[];
  created_at: Date;
  description: string;
}

@Entity()
export class User extends BaseEntity implements IUser {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column("text", { unique: true })
  @IsEmail()
  email!: string;

  @Column("boolean", { default: false })
  email_verified!: boolean;

  @Column("text")
  @IsString()
  password_hash!: string;

  @OneToMany("Node", "user", {
    cascade: true,
  })
  nodes!: Node[];

  @Column("date", { default: () => "datetime('now')" })
  created_at!: Date;

  @Column("boolean", { default: false })
  @IsBoolean()
  deleted!: boolean;

  @Column("text", { unique: true })
  @Matches(/^[a-zA-Z]+[a-zA-Z0-9_-]+$/, {
    message:
      "Username must start with a letter and can only contain letters, numbers, dashes and underscores",
  })
  handle!: string;

  @Column("text", { nullable: true })
  description!: string;

  setPassword(password: string) {
    this.password_hash = bcrypt.hashSync(password, 10);
  }

  verifyPassword(password: string) {
    return bcrypt.compareSync(password, this.password_hash);
  }

  public static profileFromUser(user: User): IUser {
    return {
      handle: user.handle,
      nodes: user.nodes ? user.nodes.map(node => node.publicNodeInfo()) : [],
      description: user.description,
      created_at: user.created_at,
    };
  }

  setEmail(email: string) {
    this.email = email;
    this.email_verified = false;
  }
}

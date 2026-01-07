export class Node {
  node_id: string;
  did: string;
  alias: string;
  ssh_public_key: string;
  user: any;
  deleted: boolean;
  external: boolean;

  constructor(node_id: string, alias: string, user?: any, deleted?: boolean) {
    this.node_id = node_id;
    this.did = `did:key:${node_id}`;
    this.alias = alias;
    this.ssh_public_key = "ssh-ed25519 MOCK_KEY";
    this.user = user;
    this.deleted = deleted || false;
    this.external = false;
  }
}

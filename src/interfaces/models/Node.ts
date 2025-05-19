interface Node {
    id: number;
    node_id: string;
    did: string;
    ssh_public_key: string;
    alias: string;
    user_id: number;
    deleted: boolean;
}

export default Node;
interface Node {
    id: number;
    nodeId: string;
    decentralizedId: string;
    sshPublicKey: string;
    alias: string;
    userId: number;
    deleted: boolean;
}

export default Node;
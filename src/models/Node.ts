import { base58btc } from 'multiformats/bases/base58';
import { Buffer } from 'buffer';

class Node {
    didKey: string;
    alias: string;
    sshPublicKey: string;
    nodeId: string;
    userId: number;
    deleted: boolean;

    constructor(nodeId: string, alias: string, userId?: number, deleted?: boolean) {

        this.nodeId = nodeId;
        this.didKey = `did:key:${nodeId};`
        this.alias = alias;
        this.sshPublicKey = this.extractSshPublicKeyFromDid();
        this.userId = userId;
        this.deleted = deleted;
    }

    extractSshPublicKeyFromDid(): string {
        const decoded = base58btc.decode(this.nodeId);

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
}

export default Node;

import { test, expect, mock, afterAll, describe } from 'bun:test';
import NodesController from '../NodesController';
import { User } from '../../entity/User';
import { Node } from '../../entity/Node';

// Valid node ID format for tests
const VALID_NODE_ID = 'z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS3';

// Create mock objects
const mockLogger = {
  debug: mock(() => {}),
  info: mock(() => {}),
  warn: mock(() => {}),
  error: mock(() => {})
};

const mockAppDataSource = {
  manager: {
    findOneBy: mock(() => {}),
    findOne: mock(() => {}),
    save: mock(() => {})
  }
};

// Create a mock Node class
class MockNode {
  id: number;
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
    this.ssh_public_key = 'ssh-ed25519 MOCK_KEY';
    this.user = user;
    this.deleted = deleted || false;
    this.external = false;
  }
}

// Mock Node class to avoid validation issues
mock.module('../../entity/Node', () => ({
  Node: MockNode
}));

// Mock modules
mock.module('../../middleware/Log.ts', () => ({
  default: mockLogger
}));

mock.module('../../providers/Database', () => ({
  AppDataSource: mockAppDataSource
}));

describe('NodesController', () => {
  describe('getNodeStatusById', () => {
    // Mock for execNodeCommand
    const originalExecNodeCommand = NodesController.execNodeCommand;
    NodesController.execNodeCommand = mock(() => Promise.resolve({ stdout: 'Node is running', stderr: '' }));

    afterAll(() => {
      // Restore original method
      NodesController.execNodeCommand = originalExecNodeCommand;
    });

    test('should return node status when user is the owner', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      const mockNode = new MockNode(VALID_NODE_ID, 'test-alias', mockUser, false);
      
      mockAppDataSource.manager.findOneBy = mock(() => mockNode);

      // Act
      const result = await NodesController.getNodeStatusById(VALID_NODE_ID, mockUser);

      // Assert
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalledWith(Node, {
        node_id: VALID_NODE_ID,
        user: mockUser,
        deleted: false
      });
      expect(NodesController.execNodeCommand).toHaveBeenCalledWith(mockNode, "node status");
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(result.content).toBe('Node is running');
    });

    test('should return 404 when node does not belong to user', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      // Return null to simulate node not found or not belonging to user
      mockAppDataSource.manager.findOneBy = mock(() => null);

      // Act
      const result = await NodesController.getNodeStatusById(VALID_NODE_ID, mockUser);

      // Assert
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalledWith(Node, {
        node_id: VALID_NODE_ID,
        user: mockUser,
        deleted: false
      });
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(result.error).toContain('No active node found');
    });

    test('should handle errors from execNodeCommand', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      const mockNode = new MockNode(VALID_NODE_ID, 'test-alias', mockUser, false);
      
      mockAppDataSource.manager.findOneBy = mock(() => mockNode);
      
      // Override the mock for this test only
      const tempMock = NodesController.execNodeCommand;
      NodesController.execNodeCommand = mock(() => null);

      // Act
      const result = await NodesController.getNodeStatusById(VALID_NODE_ID, mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toContain('Failed to retrieve node status');
      
      // Restore the mock
      NodesController.execNodeCommand = tempMock;
    });

    test('should handle database errors', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => {
        throw new Error('Database error');
      });

      // Act
      const result = await NodesController.getNodeStatusById(VALID_NODE_ID, mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toContain('Failed to retrieve node');
    });
  });
});
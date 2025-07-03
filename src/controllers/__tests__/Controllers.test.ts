import { test, expect, mock, afterAll, describe } from 'bun:test';
import UsersController from '../UsersController';
import { User } from '../../entity/User';
import { Node } from '../../entity/Node';
import jwt from 'jsonwebtoken';
import NodesController from '../NodesController';
import {beforeAll} from "@jest/globals";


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

const mockEmail = {
  sendVerificationEmail: mock(() => {})
};

const mockConfig = {
  config: () => ({
    appSecret: 'test-secret'
  })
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
mock.module('../../middleware/Log', () => ({
  default: mockLogger
}));

mock.module('../../providers/Database', () => ({
  AppDataSource: mockAppDataSource
}));

mock.module('../../providers/Email.ts', () => ({
  default: mockEmail
}));

mock.module('../../providers/Config.ts', () => ({
  default: mockConfig
}));


// Mock User class methods
const originalUserSave = User.prototype.save;
const originalUserSetEmail = User.prototype.setEmail;
const originalUserSetPassword = User.prototype.setPassword;
const originalUserProfileFromUser = User.profileFromUser;

// NodesController methods
const originalNodeStatus = NodesController.getNodeStatus;

// Mock jwt
const originalJwtVerify = jwt.verify;
jwt.verify = mock(() => ({ header: {}, payload: {}, signature: '' })) as unknown as typeof jwt.verify;

describe('UsersController', () => {

  const mockNodesController = {
    createNode: mock(() => {})
  };

  beforeAll(()=>{

    mock.module('../NodesController.ts', () => ({
      default: mockNodesController
    }));

  });

  describe('removeExternalNodeFrom', () => {
    test('should remove an external node from a user', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      const mockNode = new Node(VALID_NODE_ID, 'test-alias', mockUser, false);
      mockNode.external = true;
      mockNode.deleted = false;
      // mockUser.nodes.push(mockNode);

      mockAppDataSource.manager.findOneBy = mock(() => mockNode);
      mockAppDataSource.manager.save = mock(() => mockNode);

      // Act
      const result = await UsersController.removeExternalNodeFrom(VALID_NODE_ID, mockUser);

      // Assert
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalled();
      expect(mockNode.deleted).toBe(true);
      // expect(mockUser.nodes.pop().deleted).toBe(true);
      expect(mockAppDataSource.manager.save).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
    });

    test('should return error when node not found', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => null);

      // Act
      const result = await UsersController.removeExternalNodeFrom(VALID_NODE_ID, mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test('should handle errors', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => {
        throw new Error('Database error');
      });

      // Act
      const result = await UsersController.removeExternalNodeFrom(VALID_NODE_ID, mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe('addExternalNodeWithAliasTo', () => {
    test('should add an external node with alias to a user', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      const mockNode = new Node(VALID_NODE_ID, 'test-alias', mockUser, false);
      mockNode.external = true;


      mockAppDataSource.manager.findOneBy = mock(() => null);
      mockAppDataSource.manager.save = mock(() => ({})) as any;

      // Act
      const result = await UsersController.addExternalNodeWithAliasTo(VALID_NODE_ID, 'test-alias', mockUser);

      // Assert
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalled();
      expect(mockAppDataSource.manager.save).toHaveBeenCalled();
      expect(mockNode.user.id).toBe(mockUser.id);
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
    });

    test('should return error when node already exists', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      const existingNode = new Node(VALID_NODE_ID, 'test-alias', mockUser, false);
      existingNode.external = true;

      mockAppDataSource.manager.findOneBy = mock(() => existingNode);

      // Act
      const result = await UsersController.addExternalNodeWithAliasTo(VALID_NODE_ID, 'test-alias', mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test('should handle errors', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => null);
      mockAppDataSource.manager.save = mock(() => {
        throw new Error('Database error');
      });

      // Act
      const result = await UsersController.addExternalNodeWithAliasTo(VALID_NODE_ID, 'test-alias', mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe('retrieveProfileOf', () => {
    test('should retrieve a non-deleted user profile', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = 'testuser';
      mockUser.deleted = false;

      mockAppDataSource.manager.findOne = mock(() => mockUser);

      // Act
      const result = await UsersController.retrieveUserByHandle(mockUser.handle, false);

      // Assert
      expect(mockAppDataSource.manager.findOne).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.content).toStrictEqual(mockUser);
      expect(result.statusCode).toBe(200);
    });

    test('should return error when user not found', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOne = mock(() => null);

      // Act
      const result = await UsersController.retrieveUserByHandle(mockUser.handle, false);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test('should handle errors', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOne = mock(() => {
        throw new Error('Database error');
      });

      // Act
      const result = await UsersController.retrieveUserByHandle(mockUser.handle, false);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe('updateProfileFor', () => {
    test('should update a user profile', async () => {
      // Arrange
      const dbUser = new User();
      dbUser.id = 1;
      dbUser.handle = 'testuser';
      dbUser.email = 'test@example.com';
      dbUser.setPassword('hashedpassword');
      dbUser.deleted = false;

      const mockUser = dbUser;

      mockUser.banner_img = 'https://radicle.garden/new-banner.jpg';
      mockUser.avatar_img = 'https://radicle.garden/new-avatar.png';
      mockUser.description = 'New description';


      mockAppDataSource.manager.findOneBy = mock(() => dbUser);
      mockAppDataSource.manager.save = mock(() => dbUser);

      // Act
      const result = await UsersController.updateProfileFor(mockUser);

      // Assert
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalled();
      expect(mockAppDataSource.manager.save).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(dbUser.banner_img).toBe(mockUser.banner_img);
      expect(dbUser.avatar_img).toBe(mockUser.avatar_img);
      expect(dbUser.description).toBe(mockUser.description);
      expect(result.content).toStrictEqual(User.profileFromUser(mockUser));
      expect(result.statusCode).toBe(200);
    });

    test('should return error when user not found', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => null);

      // Act
      const result = await UsersController.updateProfileFor(mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test('should handle errors', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => {
        throw new Error('Database error');
      });

      // Act
      const result = await UsersController.updateProfileFor(mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe('retrieveUserByHandle', () => {
    test('should retrieve a user by handle', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = 'testuser';
      mockUser.email = 'test@email.com';
      mockUser.description = 'Test description';
      mockUser.banner_img = 'https://radicle.garden/new-banner.jpg';
      mockUser.avatar_img = 'https://radicle.garden/new-avatar.png';
      mockUser.deleted = false;
      mockUser.email_verified = true;

      mockAppDataSource.manager.findOne = mock(() => mockUser);

      // Act
      const result = await UsersController.retrieveUserByHandle('testuser', true);

      // Assert
      expect(mockAppDataSource.manager.findOne).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.content).toStrictEqual(User.profileFromUser(mockUser));
      expect(result.statusCode).toBe(200);
    });

    test('should handle errors', async () => {
      // Arrange
      mockAppDataSource.manager.findOne = mock(() => {
        throw new Error('Database error');
      });

      // Act
      const result = await UsersController.retrieveUserByHandle('testuser', true);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe('createNewUser', () => {
    test('should create a new user', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = 'testuser';
      mockUser.email = 'test@example.com';
      mockUser.setPassword( 'hashedpassword');
      mockUser.deleted = false;

      User.prototype.save = mock(() => Promise.resolve(mockUser));
      mockEmail.sendVerificationEmail = mock(() => true);

      // Act
      const result = await UsersController.createNewUser('testuser', 'test@example.com', 'password123');

      // Assert
      expect(User.prototype.save).toHaveBeenCalled();
      expect(mockEmail.sendVerificationEmail).toHaveBeenCalled();
      expect(result.content).toBe(mockUser);
    });

    test('should return null when sending verification email fails', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = 'testuser';
      mockUser.email = 'test@example.com';
      mockUser.setPassword('hashedpassword');
      mockUser.deleted = false;

      User.prototype.save = mock(() => Promise.resolve(mockUser));
      mockEmail.sendVerificationEmail = mock(() => false);

      // Act
      const result = await UsersController.createNewUser('testuser', 'test@example.com', 'password123');

      // Assert
      expect(mockEmail.sendVerificationEmail).toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.content).toBeNull();
      expect(result.statusCode).toBe(500);
      expect(result.error).toBeString();
    });

    test('should handle errors', async () => {
      // Arrange
      User.prototype.save = mock(() => {
        return Promise.reject(new Error('Database error'));
      });

      // Act
      const result = await UsersController.createNewUser('testuser', 'test@example.com', 'password123');

      // Assert
      expect(result.content).toBeNull();
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toBeString();
    });
  });

  describe('verifyEmailAddress', () => {
    test('should verify a user email address', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = false;

      jwt.verify = mock(() => ({ header: {}, payload: { id: 1 }, signature: '' })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => mockUser);
      mockAppDataSource.manager.save = mock(() => mockUser);
      mockNodesController.createNode = mock(() => new Node(VALID_NODE_ID, 'test-alias', mockUser, false));

      // Act
      const result = await UsersController.verifyEmailAddress('test-token');

      // Assert
      expect(jwt.verify).toHaveBeenCalled();
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalled();
      expect(mockUser.email_verified).toBe(true);
      expect(mockAppDataSource.manager.save).toHaveBeenCalled();
      expect(mockNodesController.createNode).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
    });

    test('should return success when email already verified', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = true;

      jwt.verify = mock(() => ({ header: {}, payload: { id: 1 }, signature: '' })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => mockUser);

      // Act
      const result = await UsersController.verifyEmailAddress('test-token');

      // Assert
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(result.message).toBe('Email already verified');
    });

    test('should return error when user not found', async () => {
      // Arrange
      jwt.verify = mock(() => ({ header: {}, payload: { id: 1 }, signature: '' })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => null);

      // Act
      const result = await UsersController.verifyEmailAddress('test-token');

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test('should handle errors in node creation', async () => {
      // Arrange
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = false;

      jwt.verify = mock(() => ({ header: {}, payload: { id: 1 }, signature: '' })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => mockUser);
      mockAppDataSource.manager.save = mock(() => mockUser);
      mockNodesController.createNode = mock(() => null);

      // Act
      const result = await UsersController.verifyEmailAddress('test-token');

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });

    test('should handle general errors', async () => {
      // Arrange
      jwt.verify = mock(() => {
        throw new Error('Invalid token');
      });

      // Act
      const result = await UsersController.verifyEmailAddress('test-token');

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  // Restore original methods after all tests
  afterAll(() => {
    User.prototype.save = originalUserSave;
    User.prototype.setEmail = originalUserSetEmail;
    User.prototype.setPassword = originalUserSetPassword;
    User.profileFromUser = originalUserProfileFromUser;
    NodesController.getNodeStatus = originalNodeStatus;
    jwt.verify = originalJwtVerify;

  });
});


describe('NodesController', () => {

  describe('getNodeStatus', () => {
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
      const result = await NodesController.getNodeStatus(VALID_NODE_ID, mockUser);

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
      const result = await NodesController.getNodeStatus(VALID_NODE_ID, mockUser);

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
      const result = await NodesController.getNodeStatus(VALID_NODE_ID, mockUser);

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
      const result = await NodesController.getNodeStatus(VALID_NODE_ID, mockUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toContain('Failed to retrieve node');
    });
  });
});
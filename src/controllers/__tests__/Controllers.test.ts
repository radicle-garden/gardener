import { afterAll, describe, expect, mock, test } from "bun:test";
import jwt from "jsonwebtoken";

import { beforeAll } from "@jest/globals";

import { Node } from "../../entity/Node";
import { User } from "../../entity/User";
import NodesController from "../NodesController";
import UsersController from "../UsersController";

const VALID_NODE_ID = "z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS3";

const mockLogger = {
  debug: mock(() => {}),
  info: mock(() => {}),
  warn: mock(() => {}),
  error: mock(() => {}),
};

const mockAppDataSource = {
  manager: {
    findOneBy: mock(() => {}),
    findOne: mock(() => {}),
    save: mock(() => {}),
  },
};

const mockEmail = {
  sendVerificationEmail: mock(() => {}),
};

const mockConfig = {
  config: () => ({
    appSecret: "test-secret",
  }),
};

class MockNode {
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

mock.module("../../entity/Node", () => ({
  Node: MockNode,
}));

mock.module("../../middleware/Log", () => ({
  default: mockLogger,
}));

mock.module("../../providers/Database", () => ({
  AppDataSource: mockAppDataSource,
}));

mock.module("../../providers/Email.ts", () => ({
  default: mockEmail,
}));

mock.module("../../providers/Config.ts", () => ({
  default: mockConfig,
}));

const originalUserSave = User.prototype.save;
const originalUserSetEmail = User.prototype.setEmail;
const originalUserSetPassword = User.prototype.setPassword;
const originalUserProfileFromUser = User.profileFromUser;

const originalNodeStatus = NodesController.getNodeStatus;

const originalJwtVerify = jwt.verify;
jwt.verify = mock(() => ({
  header: {},
  payload: {},
  signature: "",
})) as unknown as typeof jwt.verify;

describe("UsersController", () => {
  const mockNodesController = {
    createNode: mock(() => {}),
  };

  beforeAll(() => {
    mock.module("../NodesController.ts", () => ({
      default: mockNodesController,
    }));
  });

  describe("retrieveProfileOf", () => {
    test("should retrieve a non-deleted user profile", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = "testuser";
      mockUser.deleted = false;

      mockAppDataSource.manager.findOne = mock(() => mockUser);

      const result = await UsersController.retrieveUserByHandle(
        mockUser.handle,
        false,
      );

      expect(mockAppDataSource.manager.findOne).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.content).toStrictEqual(mockUser);
      expect(result.statusCode).toBe(200);
    });

    test("should return error when user not found", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOne = mock(() => null);

      const result = await UsersController.retrieveUserByHandle(
        mockUser.handle,
        false,
      );

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("should handle errors", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOne = mock(() => {
        throw new Error("Database error");
      });

      const result = await UsersController.retrieveUserByHandle(
        mockUser.handle,
        false,
      );

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe("retrieveUserByHandle", () => {
    test("should retrieve a user by handle", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = "testuser";
      mockUser.email = "test@email.com";
      mockUser.description = "Test description";
      mockUser.deleted = false;
      mockUser.email_verified = true;

      mockAppDataSource.manager.findOne = mock(() => mockUser);

      const result = await UsersController.retrieveUserByHandle(
        "testuser",
        true,
      );

      expect(mockAppDataSource.manager.findOne).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.content).toStrictEqual(User.profileFromUser(mockUser));
      expect(result.statusCode).toBe(200);
    });

    test("should handle errors", async () => {
      mockAppDataSource.manager.findOne = mock(() => {
        throw new Error("Database error");
      });

      const result = await UsersController.retrieveUserByHandle(
        "testuser",
        true,
      );

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  describe("createNewUser", () => {
    test("should create a new user", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = "testuser";
      mockUser.email = "test@example.com";
      mockUser.setPassword("hashedpassword");
      mockUser.deleted = false;

      User.prototype.save = mock(() => Promise.resolve(mockUser));
      mockEmail.sendVerificationEmail = mock(() => true);

      const result = await UsersController.createNewUser(
        "testuser",
        "test@example.com",
        "password123",
      );

      expect(User.prototype.save).toHaveBeenCalled();
      expect(mockEmail.sendVerificationEmail).toHaveBeenCalled();
      expect(result.content).toBe(mockUser);
    });

    test("should return null when sending verification email fails", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = "testuser";
      mockUser.email = "test@example.com";
      mockUser.setPassword("hashedpassword");
      mockUser.deleted = false;

      User.prototype.save = mock(() => Promise.resolve(mockUser));
      mockEmail.sendVerificationEmail = mock(() => false);

      const result = await UsersController.createNewUser(
        "testuser",
        "test@example.com",
        "password123",
      );

      expect(mockEmail.sendVerificationEmail).toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.content).toBeNull();
      expect(result.statusCode).toBe(500);
      expect(result.error).toBeString();
    });

    test("should handle errors", async () => {
      User.prototype.save = mock(() => {
        return Promise.reject(new Error("Database error"));
      });

      const result = await UsersController.createNewUser(
        "testuser",
        "test@example.com",
        "password123",
      );

      expect(result.content).toBeNull();
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toBeString();
    });
  });

  describe("verifyEmailAddress", () => {
    test("should verify a user email address", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = false;

      jwt.verify = mock(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => mockUser);
      mockAppDataSource.manager.save = mock(() => mockUser);
      mockNodesController.createNode = mock(
        () => new Node(VALID_NODE_ID, "test-alias", mockUser, false),
      );

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(jwt.verify).toHaveBeenCalled();
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalled();
      expect(mockUser.email_verified).toBe(true);
      expect(mockAppDataSource.manager.save).toHaveBeenCalled();
      expect(mockNodesController.createNode).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
    });

    test("should return success when email already verified", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = true;

      jwt.verify = mock(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => mockUser);

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(result.message).toBe("Email already verified");
    });

    test("should return error when user not found", async () => {
      jwt.verify = mock(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => null);

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("should handle errors in node creation", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = false;

      jwt.verify = mock(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = mock(() => mockUser);
      mockAppDataSource.manager.save = mock(() => mockUser);
      mockNodesController.createNode = mock(() => null);

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });

    test("should handle general errors", async () => {
      jwt.verify = mock(() => {
        throw new Error("Invalid token");
      });

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
    });
  });

  afterAll(() => {
    User.prototype.save = originalUserSave;
    User.prototype.setEmail = originalUserSetEmail;
    User.prototype.setPassword = originalUserSetPassword;
    User.profileFromUser = originalUserProfileFromUser;
    NodesController.getNodeStatus = originalNodeStatus;
    jwt.verify = originalJwtVerify;
  });
});

describe("NodesController", () => {
  describe("getNodeStatus", () => {
    const originalExecNodeCommand = NodesController.execNodeCommand;
    NodesController.execNodeCommand = mock(() =>
      Promise.resolve({ stdout: "Node is running", stderr: "" }),
    );

    afterAll(() => {
      NodesController.execNodeCommand = originalExecNodeCommand;
    });

    test("should return node status when user is the owner", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      const mockNode = new MockNode(
        VALID_NODE_ID,
        "test-alias",
        mockUser,
        false,
      );

      mockAppDataSource.manager.findOneBy = mock(() => mockNode);

      const result = await NodesController.getNodeStatus(
        VALID_NODE_ID,
        mockUser,
      );

      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalledWith(Node, {
        node_id: VALID_NODE_ID,
        user: mockUser,
        deleted: false,
      });
      expect(NodesController.execNodeCommand).toHaveBeenCalledWith(
        mockNode,
        "node status",
      );
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(result.content).toBe("Node is running");
    });

    test("should return 404 when node does not belong to user", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => null);

      const result = await NodesController.getNodeStatus(
        VALID_NODE_ID,
        mockUser,
      );

      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalledWith(Node, {
        node_id: VALID_NODE_ID,
        user: mockUser,
        deleted: false,
      });
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(result.error).toContain("No active node found");
    });

    test("should handle errors from execNodeCommand", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      const mockNode = new MockNode(
        VALID_NODE_ID,
        "test-alias",
        mockUser,
        false,
      );

      mockAppDataSource.manager.findOneBy = mock(() => mockNode);

      const tempMock = NodesController.execNodeCommand;
      NodesController.execNodeCommand = mock(() => Promise.resolve(null));

      const result = await NodesController.getNodeStatus(
        VALID_NODE_ID,
        mockUser,
      );

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toContain("Failed to retrieve node status");

      NodesController.execNodeCommand = tempMock;
    });

    test("should handle database errors", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      mockAppDataSource.manager.findOneBy = mock(() => {
        throw new Error("Database error");
      });

      const result = await NodesController.getNodeStatus(
        VALID_NODE_ID,
        mockUser,
      );

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(result.error).toContain("Failed to retrieve node");
    });
  });
});

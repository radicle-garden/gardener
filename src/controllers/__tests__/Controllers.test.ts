import jwt from "jsonwebtoken";

import { afterAll, describe, expect, jest, test } from "@jest/globals";

import { Node } from "../../entity/Node";
import { User } from "../../entity/User";
import { AppDataSource } from "../../providers/Database";
import Email from "../../providers/Email";
import NodesController from "../NodesController";
import UsersController from "../UsersController";

const VALID_NODE_ID = "z6MkrnXJWPndzPBxpBUaE3L3BnMeWpaQdT1V1FvkoCPFSFS3";

jest.mock("../../entity/Node");
jest.mock("../../middleware/Log");
jest.mock("../../providers/Database");
jest.mock("../../providers/Email");
jest.mock("../../providers/Config");

const mockAppDataSource = AppDataSource as any;
const mockEmail = Email as any;

const originalUserSave = User.prototype.save;
const originalUserSetEmail = User.prototype.setEmail;
const originalUserSetPassword = User.prototype.setPassword;
const originalUserProfileFromUser = User.profileFromUser;

const originalNodeStatus = NodesController.getNodeStatus;

const originalJwtVerify = jwt.verify;
jwt.verify = jest.fn(() => ({
  header: {},
  payload: {},
  signature: "",
})) as unknown as typeof jwt.verify;

describe("UsersController", () => {
  describe("retrieveProfileOf", () => {
    test("should retrieve a non-deleted user profile", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.handle = "testuser";
      mockUser.deleted = false;

      mockAppDataSource.manager.findOne = jest.fn(() => mockUser);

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

      mockAppDataSource.manager.findOne = jest.fn(() => null);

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

      mockAppDataSource.manager.findOne = jest.fn(() => {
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

      mockAppDataSource.manager.findOne = jest.fn(() => mockUser);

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
      mockAppDataSource.manager.findOne = jest.fn(() => {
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

      User.prototype.save = jest.fn(() =>
        Promise.resolve(mockUser),
      ) as typeof User.prototype.save;
      mockEmail.sendVerificationEmail = jest.fn(() => true);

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

      User.prototype.save = jest.fn(() =>
        Promise.resolve(mockUser),
      ) as typeof User.prototype.save;
      mockEmail.sendVerificationEmail = jest.fn(() => false);

      const result = await UsersController.createNewUser(
        "testuser",
        "test@example.com",
        "password123",
      );

      expect(mockEmail.sendVerificationEmail).toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.content).toBeNull();
      expect(result.statusCode).toBe(500);
      expect(typeof result.error).toBe("string");
    });

    test("should handle errors", async () => {
      User.prototype.save = jest.fn(() => {
        return Promise.reject(new Error("Database error"));
      }) as typeof User.prototype.save;

      const result = await UsersController.createNewUser(
        "testuser",
        "test@example.com",
        "password123",
      );

      expect(result.content).toBeNull();
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      expect(typeof result.error).toBe("string");
    });
  });

  describe("verifyEmailAddress", () => {
    test("should verify a user email address", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = false;

      jwt.verify = jest.fn(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = jest.fn(() => mockUser);
      mockAppDataSource.manager.save = jest.fn(() => mockUser);
      const createNodeSpy = jest
        .spyOn(NodesController, "createNode")
        .mockReturnValue(
          new Node(VALID_NODE_ID, "test-alias", mockUser, false) as any,
        );

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(jwt.verify).toHaveBeenCalled();
      expect(mockAppDataSource.manager.findOneBy).toHaveBeenCalled();
      expect(mockUser.email_verified).toBe(true);
      expect(mockAppDataSource.manager.save).toHaveBeenCalled();
      expect(createNodeSpy).toHaveBeenCalled();
      createNodeSpy.mockRestore();
      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
    });

    test("should return success when email already verified", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = true;

      jwt.verify = jest.fn(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = jest.fn(() => mockUser);

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(result.message).toBe("Email already verified");
    });

    test("should return error when user not found", async () => {
      jwt.verify = jest.fn(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = jest.fn(() => null);

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("should handle errors in node creation", async () => {
      const mockUser = new User();
      mockUser.id = 1;
      mockUser.email_verified = false;

      jwt.verify = jest.fn(() => ({
        header: {},
        payload: { id: 1 },
        signature: "",
      })) as unknown as typeof jwt.verify;
      mockAppDataSource.manager.findOneBy = jest.fn(() => mockUser);
      mockAppDataSource.manager.save = jest.fn(() => mockUser);
      const createNodeSpy = jest
        .spyOn(NodesController, "createNode")
        .mockReturnValue(null as any);

      const result = await UsersController.verifyEmailAddress("test-token");

      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(500);
      createNodeSpy.mockRestore();
    });

    test("should handle general errors", async () => {
      jwt.verify = jest.fn(() => {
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
    NodesController.execNodeCommand = jest.fn(() =>
      Promise.resolve({ stdout: "Node is running", stderr: "" }),
    ) as typeof NodesController.execNodeCommand;

    afterAll(() => {
      NodesController.execNodeCommand = originalExecNodeCommand;
    });

    test("should return node status when user is the owner", async () => {
      const mockUser = new User();
      mockUser.id = 1;

      const mockNode = new Node(VALID_NODE_ID, "test-alias", mockUser, false);

      mockAppDataSource.manager.findOneBy = jest.fn(() => mockNode);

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

      mockAppDataSource.manager.findOneBy = jest.fn(() => null);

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

      const mockNode = new Node(VALID_NODE_ID, "test-alias", mockUser, false);

      mockAppDataSource.manager.findOneBy = jest.fn(() => mockNode);

      const tempMock = NodesController.execNodeCommand;
      NodesController.execNodeCommand = jest.fn(() =>
        Promise.resolve(null),
      ) as typeof NodesController.execNodeCommand;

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

      mockAppDataSource.manager.findOneBy = jest.fn(() => {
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

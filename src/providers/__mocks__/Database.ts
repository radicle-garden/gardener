import { jest } from "@jest/globals";

export const AppDataSource = {
  manager: {
    findOneBy: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
  },
};

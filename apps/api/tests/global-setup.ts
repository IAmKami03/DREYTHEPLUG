import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

let replSet: MongoMemoryReplSet | undefined;

/**
 * Starts a single-node in-memory replica set (so transactions work in tests).
 * Set MONGO_TEST_URI to use an existing replica set instead (each test file
 * creates and drops its own randomly named database).
 */
export async function setup(project: TestProject) {
  const external = process.env.MONGO_TEST_URI;
  if (external) {
    project.provide("mongoUri", external);
    return;
  }
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  project.provide("mongoUri", replSet.getUri());
}

export async function teardown() {
  await replSet?.stop();
}

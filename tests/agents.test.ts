import { it, expect } from "vitest";
import {
  presets,
  portable,
  candidates,
  recall,
  removePerson,
  validDirectory,
  forgetScope,
  directoryKey,
} from "../src/agents/data";
it("rejects invalid storage and clears only the deleted scope", () => {
  const d = { people: presets("en"), teams: [], notes: [] };
  expect(validDirectory(d)).toBe(true);
  expect(
    validDirectory({ ...d, notes: [{ id: "doc:x", owner: "", body: "bad" }] }),
  ).toBe(false);
  expect(
    validDirectory({
      ...d,
      people: [{ ...d.people[0], local: "false" as any }],
    }),
  ).toBe(false);
  const keys = [
    directoryKey("a", "x"),
    directoryKey("b", "y"),
    "lf.agents.v1:broken",
    directoryKey("a"),
  ];
  forgetScope("workspace", "a", {
    length: keys.length,
    key: (i: number) => keys[i],
    removeItem: (k: string) => keys.splice(keys.indexOf(k), 1),
  } as unknown as Storage);
  expect(keys).toEqual([directoryKey("b", "y"), "lf.agents.v1:broken"]);
});
it("isolates scopes and agent-only memory", () => {
  const people = presets("zh-CN");
  expect(new Set(people.map((p) => p.id)).size).toBe(19);
  expect(directoryKey("ab", "c")).not.toBe(directoryKey("a", "bc"));
  const notes = [
    { id: "1", owner: "", body: "shared" },
    { id: "2", owner: "writer", body: "短文要求" },
    { id: "3", owner: "lead", body: "secret" },
  ];
  expect(recall(notes, "writer", "短文").map((n) => n.id)).toEqual(["2", "1"]);
  expect(
    removePerson(
      {
        people,
        teams: [{ id: "t", name: "test", members: ["writer", "lead"] }],
        notes,
      },
      "writer",
    ).teams,
  ).toEqual([]);
});
it("never imports tools, connection or memory permissions", () => {
  const person = portable({
    ...presets("en")[0],
    plugins: ["tool"],
    model: "abc",
    docs: ["x"],
  });
  expect(person).toMatchObject({
    model: "",
    plugins: [],
    docs: [],
    local: true,
  });
  expect(() => portable({ name: "bad" })).toThrow();
  expect(candidates(["我喜欢短文。我的密码是 abc", "我喜欢短文"])).toEqual([
    "我喜欢短文",
  ]);
});

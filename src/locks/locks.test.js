import { TextEncoder } from "util";
import { lockOf } from "../data/locks.mjs";
import { isOpen, tryWord } from "./locks";

beforeAll(() => { global.TextEncoder ||= TextEncoder; }); // every browser has it, the test page does not

test("the locked pages are locked, and a wrong word opens nothing", () => {
  expect(isOpen()).toBe(false);
  for (const word of ["", " ", "password", "1234", "doaor"]) expect(tryWord(word)).toBeNull();
  expect(isOpen()).toBe(false);
});

test("knows which addresses are behind the lock", () => {
  expect(["/main", "/light/signs", "/software/", "/notes", "/trl"].map(lockOf)).toEqual(["light", "light", "software", "notes", "trl"]);
  expect(["/", "/works/projects.html", "/stats", "/lights"].map(lockOf)).toEqual([null, null, null, null]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByFamily, memberEmail, usernameSchema, type Member } from "./access";

const m = (id: string, family_id: number | null): Member => ({
  id,
  user_id: null,
  username: id,
  full_name: id,
  family_id,
  title: "",
  roles: [],
  face_person_id: null,
  sort_order: 0,
});

test("groupByFamily : membres sans famille d'abord, puis familles dans l'ordre, familles vides ignorées", () => {
  const groups = groupByFamily(
    [m("a", 2), m("b", null), m("c", 1), m("d", 2)],
    [
      { id: 1, name: "Un" },
      { id: 2, name: "Deux" },
      { id: 3, name: "Trois" },
    ],
  );
  assert.deepEqual(
    groups.map((g) => [g.family?.name ?? null, g.members.map((x) => x.id)]),
    [
      [null, ["b"]],
      ["Un", ["c"]],
      ["Deux", ["a", "d"]],
    ],
  );
});

test("identifiants : normalisés et validés", () => {
  assert.equal(memberEmail("  Sara "), "sara@membres.balalbabilong.org");
  assert.equal(usernameSchema.parse(" Jean.Paul "), "jean.paul");
  assert.throws(() => usernameSchema.parse("famille"));
  assert.throws(() => usernameSchema.parse("jé"));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  financeSchema,
  formatFCFA,
  meditationDay,
  summarizeFinance,
  type FinanceEntry,
} from "./association";

const e = (kind: FinanceEntry["kind"], amount: number, settled = false): FinanceEntry => ({
  id: crypto.randomUUID(),
  kind,
  label: "x",
  person: "",
  amount,
  entry_date: "2026-12-01",
  settled,
  notes: "",
});

test("le résumé additionne comptes et intérêts, et seulement les dettes non remboursées", () => {
  const s = summarizeFinance([
    e("compte", 150000),
    e("compte", 50000),
    e("interet", 7500),
    e("dette", 20000),
    e("dette", 30000, true),
  ]);
  assert.equal(s.solde, 200000);
  assert.equal(s.totalInterets, 7500);
  assert.equal(s.dettesEnCours, 20000);
  assert.equal(s.dettesOuvertes, 1);
});
test("les montants s'affichent en FCFA avec des espaces normaux", () => {
  assert.equal(formatFCFA(1250000), "1 250 000 FCFA");
});
test("un montant vide ou négatif est refusé", () => {
  const base = {
    kind: "compte",
    label: "Caisse",
    person: "",
    entry_date: "2026-12-01",
    notes: "",
  } as const;
  assert.equal(financeSchema.safeParse({ ...base, amount: Number.NaN }).success, false);
  assert.equal(financeSchema.safeParse({ ...base, amount: -5 }).success, false);
  assert.equal(financeSchema.safeParse({ ...base, amount: 5000 }).success, true);
});
test("la date d'un partage est dite simplement", () => {
  const now = new Date(2026, 11, 4, 20, 0);
  assert.equal(meditationDay(new Date(2026, 11, 4, 7, 0).toISOString(), now), "aujourd'hui");
  assert.equal(meditationDay(new Date(2026, 11, 3, 7, 0).toISOString(), now), "hier");
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { incomeTax, sideJobTax, judgeFiling, marginalRate } from '../public/assets/js/tax.js';

// 国税庁の速算表で手計算した値と照合
test('所得税（復興税込み）', () => {
  assert.equal(incomeTax(0), 0);
  // 1,950,000 → 10%帯: 195,000-97,500=97,500 ×1.021=99,547.5 → 99,500
  assert.equal(incomeTax(1_950_000), 99_500);
  // 1,949,000 → 5%: 97,450 ×1.021 = 99,496.45 → 99,400
  assert.equal(incomeTax(1_949_000), 99_400);
  // 5,000,000 → 20%: 1,000,000-427,500=572,500 ×1.021=584,522.5 → 584,500
  assert.equal(incomeTax(5_000_000), 584_500);
  // 1,000円未満切り捨て
  assert.equal(incomeTax(1_000_999), incomeTax(1_000_000));
});

test('税率の境目', () => {
  assert.equal(marginalRate(3_299_000), 0.10);
  assert.equal(marginalRate(3_300_000), 0.20);
});

test('副業で増える税金', () => {
  // 課税所得300万円、副業所得50万円 → 330万+20万がまたがる
  const r = sideJobTax(3_000_000, 500_000);
  const expectedIT = incomeTax(3_500_000) - incomeTax(3_000_000);
  assert.equal(r.incomeTaxIncrease, expectedIT);
  // 3,500,000: 700,000-427,500=272,500×1.021=278,222.5→278,200 / 3,000,000: 202,500×1.021=206,752.5→206,700
  assert.equal(expectedIT, 278_200 - 206_700);
  assert.equal(r.residentTaxIncrease, 50_000);
  assert.equal(r.total, 71_500 + 50_000);
  assert.equal(r.marginalRateAfter, 0.20);
  assert.equal(sideJobTax(3_000_000, 0).total, 0);
  assert.equal(sideJobTax(-5, -5).total, 0);
});

test('確定申告の判定', () => {
  assert.equal(judgeFiling({ sideIncome: 200_000 }).incomeTaxFiling, 'not_required');
  assert.equal(judgeFiling({ sideIncome: 200_000 }).residentFiling, true);
  assert.equal(judgeFiling({ sideIncome: 200_001 }).incomeTaxFiling, 'required');
  assert.equal(judgeFiling({ sideIncome: 200_001 }).residentFiling, false);
  assert.equal(judgeFiling({ sideIncome: 100_000, secondSalary: 150_000 }).incomeTaxFiling, 'required');
  assert.equal(judgeFiling({ sideIncome: 50_000, wantsDeduction: true }).incomeTaxFiling, 'required_with_side');
  assert.equal(judgeFiling({ sideIncome: 50_000, withheld: true }).incomeTaxFiling, 'refund_possible');
  assert.equal(judgeFiling({ sideIncome: 0, mainSalaryOver20m: true }).incomeTaxFiling, 'required');
  assert.equal(judgeFiling({ sideIncome: 0 }).residentFiling, false);
});

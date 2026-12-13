// 税金計算の純粋関数（ブラウザとNodeのテストで共用）
// 出典: 国税庁 No.2260 所得税の税率、No.1900 給与所得者で確定申告が必要な人、
//       復興特別所得税（令和19年分まで 2.1%）、住民税所得割 10%（標準税率）

// 所得税の速算表（課税される所得金額, 円）
export const INCOME_TAX_BRACKETS = [
  { upTo: 1_949_000, rate: 0.05, deduction: 0 },
  { upTo: 3_299_000, rate: 0.10, deduction: 97_500 },
  { upTo: 6_949_000, rate: 0.20, deduction: 427_500 },
  { upTo: 8_999_000, rate: 0.23, deduction: 636_000 },
  { upTo: 17_999_000, rate: 0.33, deduction: 1_536_000 },
  { upTo: 39_999_000, rate: 0.40, deduction: 2_796_000 },
  { upTo: Infinity, rate: 0.45, deduction: 4_796_000 },
];

export const RECONSTRUCTION_RATE = 0.021; // 復興特別所得税
export const RESIDENT_RATE = 0.10;        // 住民税所得割（標準）

// 課税所得は1,000円未満切り捨て
const floor1000 = (n) => Math.floor(Math.max(0, n) / 1000) * 1000;

export function incomeTax(taxableIncome) {
  const t = floor1000(taxableIncome);
  const b = INCOME_TAX_BRACKETS.find((x) => t <= x.upTo);
  const base = Math.max(0, t * b.rate - b.deduction);
  // 復興特別所得税を含む。100円未満切り捨て
  return Math.floor((base * (1 + RECONSTRUCTION_RATE)) / 100) * 100;
}

export function marginalRate(taxableIncome) {
  const t = floor1000(taxableIncome);
  return INCOME_TAX_BRACKETS.find((x) => t <= x.upTo).rate;
}

/**
 * 副業で増える税金の概算
 * @param {number} baseTaxable 本業のみの課税所得（源泉徴収票: 給与所得控除後の金額 − 所得控除の額の合計額）
 * @param {number} sideIncome 副業の所得（収入 − 経費）
 */
export function sideJobTax(baseTaxable, sideIncome) {
  const base = Math.max(0, baseTaxable);
  const side = Math.max(0, sideIncome);
  const incomeTaxIncrease = incomeTax(base + side) - incomeTax(base);
  // 住民税は課税標準が所得税と異なる（人的控除差）ため、副業所得×10%で近似
  const residentTaxIncrease = Math.floor((side * RESIDENT_RATE) / 100) * 100;
  const total = incomeTaxIncrease + residentTaxIncrease;
  return {
    incomeTaxIncrease,
    residentTaxIncrease,
    total,
    takeHome: side - total,
    effectiveRate: side > 0 ? total / side : 0,
    marginalRateBefore: marginalRate(base),
    marginalRateAfter: marginalRate(base + side),
  };
}

/**
 * 確定申告・住民税申告が必要かの判定（給与所得者・年末調整済み・給与1か所を前提）
 * @param {object} a
 * @param {number} a.sideIncome 副業の所得（給与以外。収入−経費）
 * @param {number} a.secondSalary 年末調整されていない2か所目の給与収入
 * @param {boolean} a.mainSalaryOver20m 本業の給与収入が2,000万円超
 * @param {boolean} a.wantsDeduction 医療費控除・ふるさと納税（6自治体以上 or ワンストップ未申請）・住宅ローン控除初年度などを受けたい
 * @param {boolean} a.withheld 副業の報酬から源泉徴収されている
 */
export function judgeFiling(a) {
  const side = Math.max(0, a.sideIncome || 0);
  const second = Math.max(0, a.secondSalary || 0);
  const reasons = [];
  let incomeTaxFiling = 'not_required';

  if (a.mainSalaryOver20m) {
    incomeTaxFiling = 'required';
    reasons.push('給与収入が2,000万円を超えるため、年末調整の対象外で確定申告が必要です。');
  }
  if (second > 0 && second + side > 200_000) {
    incomeTaxFiling = 'required';
    reasons.push('年末調整されていない2か所目の給与と、副業の所得の合計が20万円を超えています。');
  } else if (side > 200_000) {
    incomeTaxFiling = 'required';
    reasons.push('給与以外の副業の所得が20万円を超えています。');
  }
  if (incomeTaxFiling !== 'required' && a.wantsDeduction) {
    incomeTaxFiling = 'required_with_side';
    reasons.push('控除を受けるために確定申告をする場合、20万円以下の副業の所得も合わせて申告する必要があります。');
  }
  if (incomeTaxFiling === 'not_required' && a.withheld && side > 0) {
    incomeTaxFiling = 'refund_possible';
    reasons.push('副業の報酬から源泉徴収されているため、申告すると払いすぎた税金が戻る可能性があります。');
  }

  // 住民税: 所得税の確定申告をしない場合、20万円以下でも副業所得があれば市区町村への申告が必要
  const residentFiling =
    (incomeTaxFiling === 'not_required' || incomeTaxFiling === 'refund_possible') && (side > 0 || second > 0);

  return { incomeTaxFiling, residentFiling, reasons };
}

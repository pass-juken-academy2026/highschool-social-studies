'use strict';
const fs = require('node:fs');
function extractArray(source, marker) {
  const at = source.indexOf('const ' + marker + '=');
  if (at < 0) throw new Error('Missing array: ' + marker);
  const open = source.indexOf('[', at);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"') { quote = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return JSON.parse(source.slice(open, i + 1));
    }
  }
  throw new Error('Unclosed array: ' + marker);
}
const index = fs.readFileSync('index.html', 'utf8');
const practice = fs.readFileSync('practice.html', 'utf8');
const errors = [];
const a = index.indexOf('const COMMON_CASES=');
const b = index.indexOf('const EXTRA_QUESTIONS=', a);
const casesSource = a >= 0 && b > a ? index.slice(a, b) : '';
const tracks = ['geo', 'jhist', 'whist', 'politics', 'ethics', 'integrated'];
for (const track of tracks) if (!new RegExp('\\b' + track + '\\s*:\\s*\\[').test(casesSource)) errors.push('Missing common-test track: ' + track);
const caseCount = (casesSource.match(/makeSocialCase\(/g) || []).length;
const questionCalls = [...casesSource.matchAll(/makeSocialQuestion\("([^"]*)"/g)];
const questionRecords = [...casesSource.matchAll(/makeSocialQuestion\("([^"]*)",\s*\[([^\]]*)\],\s*([0-9]+),\s*"([^"]*)"/g)];
if (caseCount !== 42) errors.push('Expected 42 common/mock cases, found ' + caseCount);
if (questionCalls.length !== 192) errors.push('Expected 192 common/mock questions, found ' + questionCalls.length);
if (questionRecords.length !== 192) errors.push('Expected to parse 192 complete common/mock question records, found ' + questionRecords.length);
const expectedTrackSpecific = [
  ['財政政策を評価する際に確認したいことは？', '実施期間・対象範囲・景気への効果・費用と将来の財政負担'],
  ['統計と住民意見の内容が食い違う場合', '対象者・調査方法・期間を確かめ、違いが生じた背景を調べる']
];
for (const [promptPart, answerPart] of expectedTrackSpecific) {
  const q = questionRecords.find(item => item[1].includes(promptPart));
  const options = q ? [...q[2].matchAll(/"([^"]*)"/g)].map(x => x[1]) : [];
  if (!q || options[Number(q[3])] !== answerPart) errors.push('Track-specific expected answer mismatch: ' + promptPart);
}
const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const seenCasePrompts = new Set();
for (const match of questionCalls) {
  const prompt = normalize(match[1]);
  if (seenCasePrompts.has(prompt)) errors.push('Duplicate track-specific question prompt: ' + match[1]);
  seenCasePrompts.add(prompt);
}
for (const [i, match] of questionRecords.entries()) {
  const prompt = match[1];
  const options = [...match[2].matchAll(/"([^"]*)"/g)].map(option => option[1]);
  const answer = Number(match[3]);
  const explanation = match[4];
  if (!prompt.trim()) errors.push('Track-specific question ' + (i + 1) + ': missing prompt.');
  if (options.length !== 4 || options.some(option => !option.trim())) errors.push('Track-specific question ' + (i + 1) + ': expected four non-empty options.');
  if (new Set(options).size !== options.length) errors.push('Track-specific question ' + (i + 1) + ': duplicate options.');
  if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) errors.push('Track-specific question ' + (i + 1) + ': answer index out of range.');
  const statedAnswer = explanation.match(/正解は([A-D])/);
  if (statedAnswer && answer !== statedAnswer[1].charCodeAt(0) - 65) errors.push('Track-specific question ' + (i + 1) + ': explanation answer label does not match answer index.');
  if (explanation.trim().length < 8) errors.push('Track-specific question ' + (i + 1) + ': missing or too-short explanation.');
}
const caseMatches = [...casesSource.matchAll(/makeSocialCase\("([^"]*)","([^"]*)",\s*"([^"]*)",\[/g)];
for (let i = 0; i < caseMatches.length; i++) {
  const match = caseMatches[i], end = caseMatches[i + 1]?.index ?? casesSource.length;
  const caseSource = casesSource.slice(match.index, end);
  const qMatches = [...caseSource.matchAll(/makeSocialQuestion\("([^"]*)",\s*\[([^\]]*)\],\s*(\d+),/g)];
  if (match[2].length < 200) errors.push('Case stimulus shorter than 200 characters: ' + match[1]);
  if (![4, 8].includes(qMatches.length)) errors.push(match[1] + ': expected four or eight linked questions');
  const positions = [0, 0, 0, 0];
  for (const q of qMatches) positions[Number(q[3])]++;
  if (Math.max(...positions) - Math.min(...positions) > 1) errors.push(match[1] + ': answer positions are imbalanced');
}
const contractStart = casesSource.indexOf('makeSocialCase("大問6・社会契約説と近代国家"');
const contractEnd = contractStart >= 0 ? casesSource.indexOf(']),', contractStart) : -1;
if (contractStart < 0 || contractEnd < 0) errors.push('Missing social-contract ethics case.');
else {
  const contractSource = casesSource.slice(contractStart, contractEnd);
  const contractQuestions = [...contractSource.matchAll(/makeSocialQuestion\("([^"]*)",\s*\[([^\]]*)\],\s*(\d+),\s*"([^"]*)"/g)];
  const expectedContract = [
    ['ホッブズが社会契約', '安全と平和を保つため、強い主権者に権限を委ねること'],
    ['ロックの政治思想', '生命・自由・財産などの自然権を政府が守ること'],
    ['ルソーの一般意志', '共同体全体の共通利益を目指す意志'],
    ['三者の社会契約説', '自然状態・権利・主権の考え方の違いを比べる']
  ];
  if (contractQuestions.length !== expectedContract.length) errors.push('Social-contract case should contain four questions.');
  for (const [i, [promptPart, answerPart]] of expectedContract.entries()) {
    const q = contractQuestions[i];
    const options = q ? [...q[2].matchAll(/"([^"]*)"/g)].map(x => x[1]) : [];
    if (!q || !q[1].includes(promptPart) || options[Number(q[3])] !== answerPart) {
      errors.push('Social-contract answer mismatch at question ' + (i + 1));
    }
  }
}

let stimuli, questions, advancedSocial, baseBank;
try {
  stimuli = extractArray(practice, 'COMMON_STIMULI');
  questions = extractArray(practice, 'COMMON_TEST');
  advancedSocial = extractArray(practice, 'ADVANCED_SOCIAL_QUESTIONS');
  baseBank = extractArray(practice, 'BANK');
} catch (e) { errors.push(e.message); }
if (advancedSocial && baseBank) {
  const bank = baseBank.concat(advancedSocial);
  if (baseBank.length !== 36 || advancedSocial.length !== 8) errors.push('Expected 36 base and eight advanced social-bank questions.');
  const allPrompts = new Set();
  const allPositions = [0, 0, 0, 0];
  for (const [i, q] of bank.entries()) {
    const label = 'social bank question ' + (i + 1);
    const expectedLength = i < baseBank.length ? 4 : 5;
    if (!Array.isArray(q) || q.length !== expectedLength) { errors.push(label + ': invalid record shape'); continue; }
    if (!Array.isArray(q[1]) || q[1].length !== 4 || q[1].some(x => typeof x !== 'string' || !x.trim())) errors.push(label + ': expected four non-empty options');
    if (!Number.isInteger(q[2]) || q[2] < 0 || q[2] > 3) errors.push(label + ': invalid answer index');
    else allPositions[q[2]]++;
    if (typeof q[3] !== 'string' || !q[3].trim()) errors.push(label + ': missing explanation');
    const prompt = normalize(q[0]);
    if (allPrompts.has(prompt)) errors.push(label + ': duplicate prompt');
    allPrompts.add(prompt);
    if (new Set(q[1].map(normalize)).size !== q[1].length) errors.push(label + ': duplicate options');
  }
  if (allPositions.some(n => n !== 11)) errors.push('Social-bank answer positions should be balanced 11 per option; found ' + allPositions.join('/'));
  const expectedBase = [
    [0, '地図上で等しい気圧', '等圧線'],
    [1, '人口ピラミッドで高齢者', '少子高齢化が進み、将来の人口減少が課題となりうる構成'],
    [2, '歴史資料の記述を', '成立時期・作成者・目的を確認し、資料が示す範囲を見極める'],
    [3, '複数の地域の近代化', '開始時期・制度・国際関係・産業構造などの条件をそろえて比較する'],
    [4, '等高線の間隔が周囲より狭く', '水平距離に対する標高の変化が大きい急斜面'],
    [5, '人口規模が異なる2地域の医療', '人口当たりの利用者数や利用率を比べる'],
    [6, 'A国の人口は1000万人', 'B国'],
    [7, '鎌倉幕府が御家人を統制', '御成敗式目'], 
    [8, '雨温図で年間を通じて気温が高く', '緯度だけでなく季節風や気圧帯も確認する'],
    [9, '下関条約で清が日本に割譲', '台湾と澎湖諸島'], 
    [10, '明治維新（1868年）', '明治維新→憲法発布→日清戦争'],
    [11, '産業革命期に都市人口', '工場などの雇用を求めて人々が都市へ移動したため'],
    [12, '地租改正で、地租を納める基準', '土地の地価'],
    [13, '谷を横切る等高線がV字状', '上流側'],
    [14, '単位面積当たりの収穫量', 'B地域'],
    [15, '三権分立の主な目的', '権力を分け、相互に抑制・均衡させる'],
    [16, '議院内閣制の特徴', '内閣が議会の信任を基礎として成り立つ'],
    [17, '学校で食品ロス削減策', '実施前後の残食量を同じ単位・条件で記録し、人数差も考慮して比較する'],
    [18, '日本国憲法の三大原則', '国民主権・基本的人権の尊重・平和主義'],
    [19, '法律を制定する中心的な機関', '国会'],
    [20, '裁判所が法律などの合憲性', '違憲審査権'],
    [21, '消費者物価指数（CPI）が継続的', 'インフレーション'],
    [22, '需要が増え、供給が変わらない', '上がる'],
    [23, '中央銀行が公開市場操作', '金融市場の資金量や金利環境'],
    [24, '縮尺1:50,000', '2km'],
    [25, '海洋プレートが大陸プレート', '地震や火山活動'],
    [26, '産業革命が最初に本格化', 'イギリス'],
    [27, '大日本帝国憲法が発布', '1889年'],
    [28, '国連安全保障理事会の常任理事国', '拒否権'],
    [29, '比例代表制の主な特徴', '政党などの得票に応じて議席を配分する'],
    [30, '経度が東へ30°', '2時間進む'],
    [31, '有権者1,200人', '70%'],
    [32, '所得が高くなるほど、所得に対する税率', '累進課税'], 
    [33, '価格が1000円から1100円', '1'],
    [34, '国の歳出が歳入', '財政赤字'],
    [35, '円安になると', '下がり、価格競争力が高まりやすい']
  ];
  for (const [index, promptPart, expectedAnswer] of expectedBase) {
    const q = baseBank[index];
    if (!q || !String(q[0]).includes(promptPart) || q[1][q[2]] !== expectedAnswer) {
      errors.push('Social-bank replacement answer mismatch at question ' + (index + 1));
    }
  }
}
if (advancedSocial) {
  if (advancedSocial.length !== 8) errors.push('Expected eight advanced social questions.');
  const advancedPositions = [0, 0, 0, 0];
  const advancedPrompts = new Set();
  for (const [i, q] of advancedSocial.entries()) {
    const label = 'advanced social question ' + (i + 1);
    if (!Array.isArray(q) || q.length !== 5) { errors.push(label + ': invalid record shape'); continue; }
    if (!Array.isArray(q[1]) || q[1].length !== 4 || q[1].some(x => typeof x !== 'string' || !x.trim())) errors.push(label + ': expected four non-empty options');
    if (!Number.isInteger(q[2]) || q[2] < 0 || q[2] > 3) errors.push(label + ': invalid answer index');
    else advancedPositions[q[2]]++;
    if (typeof q[3] !== 'string' || q[3].trim().length < 15) errors.push(label + ': missing or insufficient explanation');
    if (!Number.isInteger(q[4]) || q[4] < 0 || q[4] >= (stimuli || []).length) errors.push(label + ': invalid stimulus index');
    const prompt = normalize(q[0]);
    if (advancedPrompts.has(prompt)) errors.push(label + ': duplicate prompt');
    advancedPrompts.add(prompt);
    if (new Set(q[1].map(normalize)).size !== q[1].length) errors.push(label + ': duplicate options');
  }
  if (advancedPositions.some(n => n !== 2)) errors.push('Advanced social answer positions should be balanced 2 per option.');
  const expected = [
    ['沿岸都市Aと内陸都市B', '沿岸部では海洋が熱を蓄えたり放出したりし、気温変化を緩和する'],
    ['風上側で湿った空気', '上昇時の冷却・凝結と、下降時の昇温・乾燥'],
    ['国Aは労働者1人で米10単位', '国B。布1単位の機会費用は米1単位で、国Aより低い'], 
    ['年間生産量は1,200個から1,500個', '12個から10個に減少し'],
    ['需要が増加する一方、供給は減少', '価格は上がるが、取引量の変化は需要・供給の変化幅によって異なる'],
    ['名目賃金が前年より2％', 'おおむね低下した'],
    ['内閣不信任決議案が可決', '10日以内に衆議院が解散されなければ'],
    ['新しい条例案', '住民の意見募集や公聴会を行い']
  ];
  for (const [promptPart, answerPart] of expected) {
    const q = advancedSocial.find(item => String(item[0]).includes(promptPart));
    if (!q) errors.push('Missing advanced social answer-check target: ' + promptPart);
    else if (!normalize(q[1][q[2]]).includes(normalize(answerPart))) errors.push('Advanced social answer mismatch: ' + promptPart);
  }

  const revisedAdvanced = [
    ['沿岸都市Aと内陸都市B', '沿岸部では海洋が熱を蓄えたり放出したりし'],
    ['国Aは労働者1人で米10単位', '国B。布1単位の機会費用は米1単位で、国Aより低い'], 
    ['年間生産量は1,200個から1,500個', '12個から10個に減少し'],
    ['需要が増加する一方、供給は減少', '価格は上がるが、取引量の変化は需要・供給の変化幅によって異なる']
  ];
  for (const [promptPart, answerPart] of revisedAdvanced) {
    const q = advancedSocial.find(item => String(item[0]).includes(promptPart));
    if (!q || !normalize(q[1][q[2]]).includes(normalize(answerPart))) {
      errors.push('Advanced semantic-overlap revision missing: ' + promptPart);
    }
  }
  const comparativeAdvantage = advancedSocial[2];
  if (!comparativeAdvantage || !String(comparativeAdvantage[0]).includes('国Aは労働者1人で米10単位') ||
      comparativeAdvantage[2] !== 3 ||
      !String(comparativeAdvantage[1][comparativeAdvantage[2]]).includes('国B。布1単位の機会費用は米1単位')) {
    errors.push('Advanced social question 3: comparative-advantage calculation or answer is incorrect.');
  }
  if (advancedSocial.some(q => String(q[0]).includes('工場の記録に賃金の記載'))) {
    errors.push('Retired historical-source inference question remains in advanced social bank.');
  }
  if (advancedSocial.some(q => /人口1人当たりの輸出額|需要が増加し、供給曲線は変化しない|鉄道の開通が輸送費や移動時間を下げ/.test(q[0]))) {
    errors.push('An advanced question with a repeated base-bank skill remains.');
  }
}
try {
  stimuli = extractArray(practice, 'COMMON_STIMULI');
  questions = extractArray(practice, 'COMMON_TEST');
} catch (e) { errors.push(e.message); }
if (stimuli && stimuli.length !== 4) errors.push('Generic practice should have four stimuli.');
if (questions && questions.length !== 20) errors.push('Generic practice should have 20 questions.');
if (questions && stimuli) {
  const genericPositions = [0, 0, 0, 0];
  for (const stimulus of stimuli) if (typeof stimulus.text !== 'string' || stimulus.text.length < 200) errors.push('Generic stimulus shorter than 200 characters.');
  const counts = new Map(), seen = new Set(), prompts = new Set();
  let previous = null;
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i], label = 'generic question ' + (i + 1);
    if (!Array.isArray(q) || q.length !== 5) { errors.push(label + ': invalid record shape'); continue; }
    if (!Array.isArray(q[1]) || q[1].length !== 4 || q[1].some(x => typeof x !== 'string' || !x.trim())) errors.push(label + ': expected four options');
    if (!Number.isInteger(q[2]) || q[2] < 0 || q[2] > 3) errors.push(label + ': invalid answer index');
    if (typeof q[3] !== 'string' || !q[3].trim()) errors.push(label + ': missing explanation');
    if (!Number.isInteger(q[4]) || q[4] < 0 || q[4] >= stimuli.length) errors.push(label + ': invalid stimulus index');
    if (q[4] !== previous) {
      if (seen.has(q[4])) errors.push(label + ': a stimulus is split across groups');
      seen.add(q[4]); previous = q[4];
    }
    counts.set(q[4], (counts.get(q[4]) || 0) + 1);
    genericPositions[q[2]]++;
    const prompt = normalize(q[0]);
    if (prompts.has(prompt)) errors.push(label + ': duplicate generic prompt');
    prompts.add(prompt);
  }
  for (let i = 0; i < stimuli.length; i++) if (counts.get(i) !== 5) errors.push('Stimulus ' + i + ' should have five questions.');
  if (genericPositions.some(n => n !== 5)) errors.push('Generic common-test answer positions should be balanced 5 per option.');
}

const expectedGeneric = [
  ['65歳以上の人口が総人口', '30%'],
  ['資料Aから確実に読み取れる', '15〜64歳が人口の過半数を占める'],
  ['資料Aだけでは判断できない', '将来の人口推移'],
  ['年齢構成を踏まえた政策', '将来人口の推計や年齢層別の住民需要'],
  ['生産年齢人口は年少人口と高齢人口', '約1.38倍'],
  ['教育を選んだ人の割合', '40%'],
  ['回答数が2番目に多い', '公共交通'],
  ['資料Bから直接言える', '回答者の40%が教育を選んだ'],
  ['資料Bを政策決定に使う際', '回答者の属性や調査方法も確認する'],
  ['教育または公共交通を選んだ回答者', '70%'],
  ['教育と道路・公共施設', '45億円'],
  ['福祉予算が総予算', '45%'],
  ['資料Cから読み取れる', '福祉の配分額が4分野で最大'],
  ['資料Cだけでは断定できない', '予算配分が住民の満足度を必ず高めること'],
  ['福祉予算は教育予算', '1.8倍'],
  ['最も早く起きた出来事', '工場の設立'],
  ['手紙から読み取れる', '経営者は輸送の改善を評価し、通勤に不便を感じる労働者もいた'],
  ['労働者の生活への影響をさらに調べる', '当時の賃金・労働時間・通勤時間の記録'],
  ['異なる立場の資料を比較する', '立場による見方の違いと共通点を確かめる'],
  ['1915年の手紙が作成された時期', '鉄道開通より後で、都市人口増加より前']
];
if (questions) {
  for (const [i, [promptPart, expectedAnswer]] of expectedGeneric.entries()) {
    const q = questions[i];
    if (!q || !String(q[0]).includes(promptPart) || q[1]?.[q[2]] !== expectedAnswer) {
      errors.push('Generic common-test answer mismatch at question ' + (i + 1));
    }
  }
}

const crossBankPrompts = [
  ...questionRecords.map(item => item[1]),
  ...(baseBank || []).map(item => item[0]),
  ...(advancedSocial || []).map(item => item[0]),
  ...(questions || []).map(item => item[0])
];
if (crossBankPrompts.length !== 256) errors.push('Expected 256 questions across track-specific, practice, advanced, and generic common-test banks; found ' + crossBankPrompts.length);
const crossBankSeen = new Set();
for (const [i, prompt] of crossBankPrompts.entries()) {
  const normalized = normalize(prompt);
  if (crossBankSeen.has(normalized)) errors.push('Duplicate question prompt across social-studies banks at combined question ' + (i + 1) + ': ' + prompt);
  crossBankSeen.add(normalized);
}

const sourceHtml = fs.readFileSync('index.html', 'utf8');
const weakDistractors = ['資料の色だけ','政策名の長さ','担当者の好みだけ','工場と無関係な星座の記録','一日の天気だけ','企業名の文字数','広告の文字数','議会の建物の色だけ','利用者の意見を全て無視すること'];
for (const phrase of weakDistractors) if (sourceHtml.includes(phrase)) errors.push('Weak common-test distractor remains: ' + phrase);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Social studies common-test data OK: six tracks, 42 cases/192 questions, plus four linked generic stimuli.');

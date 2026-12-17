import { signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { adminDb, candidateAuth, candidateDb } from '../firebase-config.js';

(() => {
  'use strict';

  const RESULTS_KEY = 'pdmAssessmentResults';
  const CANDIDATE_KEY = 'pdmAssessmentCandidate';
  const PROGRESS_KEY = 'pdmAssessmentProgress';
  const WARNING_SETTINGS_COLLECTION = 'pdmSettings';
  const WARNING_SETTINGS_DOCUMENT = 'assessmentBehavior';
  const LEAVE_WARNING_FIELD = 'leaveAssessmentWarning';
  const COPY_PASTE_RESTRICTION_FIELD = 'preventAnswerCopyPaste';
  const ASSESSMENT_DURATION_MS = 35 * 60 * 1000;
  const PASSING_SCORE = 31;
  const TOTAL_POINTS = 36;
  let candidateAuthPromise;

  const answers = {
    q1a: [['123rd jackson blvd', 'jersey city', 'nj', '07220']],
    q1b: [['748 784 1245'], ['7487841245']],
    q1c: [['123rd jackson blvd', 'jersey city', 'nj', '07220']],
    q1d: [['dr s v kumar'], ['s v kumar']],
    q1e: [['dr s v kumar'], ['s v kumar']],
    q1f: [['dr s v kumar'], ['s v kumar']],
    q2aBuyer: [['dr baldwin'], ['baldwin']],
    q2aDate: [['january 2 2017'], ['jan 2 2017'], ['2 january 2017'], ['2nd january 2017'], ['2 jan 2017'], ['2nd jan 2017'], ['01 02 2017'], ['01 02']],
    q2b: [['208 522 8061'], ['2085228061']],
    q2c: [['zimbi dental']],
    q2d: [
      ['zimbi dental'],
      ['1400', 'e', '17th', 'street'],
      ['idaho', 'falls', 'id', '83404']
    ],
    q2e: [['zimbi dental']],
    q3: [['true']],
    q4aAddress: [
      ['425', 'south avalon', 'park blvd', 'suite 500', 'orlando', '32828'],
      ['425', 'south avalon', 'park boulevard', 'suite 500', 'orlando', '32828'],
      ['425', 'south avalon', 'park blvd', 'ste 500', 'orlando', '32828'],
      ['425', 'south avalon', 'park boulevard', 'ste 500', 'orlando', '32828'],
      ['425', 's avalon', 'park blvd', 'suite 500', 'orlando', '32828'],
      ['425', 's avalon', 'park boulevard', 'suite 500', 'orlando', '32828'],
      ['425', 's avalon', 'park blvd', 'ste 500', 'orlando', '32828'],
      ['425', 's avalon', 'park boulevard', 'ste 500', 'orlando', '32828'],
      ['425 south avalon blvd', 'suite 500', 'orlando', '32828'],
      ['425 south avalon boulevard', 'suite 500', 'orlando', '32828'],
      ['425 s avalon blvd', 'suite 500', 'orlando', '32828'],
      ['425 s avalon boulevard', 'suite 500', 'orlando', '32828'],
      ['425 south avalon blvd', 'ste 500', 'orlando', '32828'],
      ['425 south avalon boulevard', 'ste 500', 'orlando', '32828'],
      ['425 s avalon blvd', 'ste 500', 'orlando', '32828'],
      ['425 s avalon boulevard', 'ste 500', 'orlando', '32828']
    ],
    q4aTaxId: [['820885757']],
    q4bAddress: [
      ['6415', 'south chickasaw trail', 'orlando', '32829'],
      ['6415', 'south chickasaw trl', 'orlando', '32829'],
      ['6415', 's chickasaw trail', 'orlando', '32829'],
      ['6415', 's chickasaw trl', 'orlando', '32829'],
      ['6415 south chickshaw trail', 'orlando', 'florida', '32829'],
      ['6415', 'south chicksaw trail', 'orlando', '32829'],
      ['6415 south chickasaw', 'orlando', '32829'],
      ['6415 s chickasaw', 'orlando', '32829']
    ],
    q4bTaxId: [['270080079']],
    q4c: [['split', 'practice', 'partnership'], ['split', 'practices', 'partnership'], ['separated', 'practices', 'partnership']],
    q4d: [['05 01 2017'], ['may 1 2017'], ['may 01 2017']],
    q5r1initial: [['05 20 2010'], ['05 20 10']],
    q5r1next: [['11 20 2012'], ['11 20 12']],
    q5r2initial: [['08 19 2010'], ['08 19 10']],
    q5r2next: [['02 19 2013'], ['02 19 13']],
    q5r3last: [['05 20 2010'], ['05 20 10']],
    q5r3next: [['11 20 2012'], ['11 20 12']],
    q5r4last: [['08 23 2010'], ['08 23 10']],
    q5r4next: [['02 23 2013'], ['02 23 13']],
    q6aTermDate: [['03 31 2017'], ['march 31 2017'], ['31st march 2017']],
    q6aEffectiveDate: [['04 01 2017'], ['april 1 2017'], ['1st april 2017']],
    q6b: [['no phone'], ['no phone number'], ['no number'], ['not provided']],
    q7a: [['03 01 2016'], ['03 01'], ['march 1 2016'], ['march 1'], ['1st march 2016'], ['1st march']],
    q8a: [['08 15 2000'], ['august 15 2000']],
    q8bStartDate: [['07 01 1996'], ['july 1 1996']],
    q8bEndDate: [['08 15 2000'], ['august 15 2000']],
    q9a: [['01 01 2016'], ['january 1 2016']],
    q9bStartDate: [['09 01 2010'], ['september 1 2010']],
    q9bEndDate: [['09 12 2014'], ['september 12 2014']],
    q9c: [['hindi', 'urdu'], ['hindi urdu'], ['hindi and urdu']],
    q10a: [['2002']],
    q10b: [['06 15 2006'], ['june 15 2006']],
    q10c: [['no', '0 5'], ['no', '0 to 5'], ['no', 'age limit'], ['cannot', '8 year']]
  };
  const scoredAnswerIds = new Set([...Object.keys(answers), 'q7b']);
  const halfPointAnswerIds = new Set([
    'q2aBuyer', 'q2aDate',
    'q4aAddress', 'q4aTaxId', 'q4bAddress', 'q4bTaxId',
    'q6aTermDate', 'q6aEffectiveDate',
    'q8bStartDate', 'q8bEndDate',
    'q9bStartDate', 'q9bEndDate'
  ]);
  function calculateItemRestCorrelation(itemScores, restScores) {
    if (itemScores.length < 2 || restScores.length !== itemScores.length) return null;
    const itemMean = itemScores.reduce((total, score) => total + score, 0) / itemScores.length;
    const restMean = restScores.reduce((total, score) => total + score, 0) / restScores.length;
    let crossDeviation = 0;
    let itemDeviation = 0;
    let restDeviation = 0;
    itemScores.forEach((score, index) => {
      const itemDifference = score - itemMean;
      const restDifference = restScores[index] - restMean;
      crossDeviation += itemDifference * restDifference;
      itemDeviation += itemDifference * itemDifference;
      restDeviation += restDifference * restDifference;
    });
    const denominator = Math.sqrt(itemDeviation * restDeviation);
    return denominator > 0 ? crossDeviation / denominator : null;
  }
  function analyzeItemResponseConsistency(responsePatterns) {
    const answerIds = [...scoredAnswerIds];
    const completePatterns = responsePatterns.filter(pattern => answerIds.every(answerId => pattern.has(answerId)));
    const scoreRows = completePatterns.map(pattern => answerIds.map(answerId => (
      pattern.get(answerId) ? (halfPointAnswerIds.has(answerId) ? 0.5 : 1) : 0
    )));
    const totalScores = scoreRows.map(scores => scores.reduce((total, score) => total + score, 0));
    const totalMean = totalScores.length
      ? totalScores.reduce((total, score) => total + score, 0) / totalScores.length
      : 0;
    const totalDeviation = totalScores.reduce((total, score) => total + (score - totalMean) ** 2, 0);
    const itemDeviationTotal = answerIds.reduce((total, answerId, itemIndex) => {
      const itemScores = scoreRows.map(scores => scores[itemIndex]);
      const itemMean = itemScores.length
        ? itemScores.reduce((sum, score) => sum + score, 0) / itemScores.length
        : 0;
      return total + itemScores.reduce((sum, score) => sum + (score - itemMean) ** 2, 0);
    }, 0);
    const alpha = scoreRows.length > 1 && answerIds.length > 1 && totalDeviation > 0
      ? answerIds.length / (answerIds.length - 1) * (1 - itemDeviationTotal / totalDeviation)
      : null;
    const itemRestCorrelations = new Map();
    const itemDiscriminationIndices = new Map(answerIds.map(answerId => [answerId, null]));
    const groupSize = Math.floor(completePatterns.length * 0.27);
    if (groupSize >= 2 && groupSize * 2 <= completePatterns.length) {
      const rankedRows = scoreRows.map((scores, index) => ({
        scores,
        total: totalScores[index]
      })).sort((first, second) => second.total - first.total);
      const upperBoundary = rankedRows[groupSize - 1].total;
      const lowerBoundary = rankedRows[rankedRows.length - groupSize].total;
      if (upperBoundary > lowerBoundary) {
        const upperGroup = rankedRows.filter(row => row.total >= upperBoundary);
        const lowerGroup = rankedRows.filter(row => row.total <= lowerBoundary);
        answerIds.forEach((answerId, itemIndex) => {
          const upperProportion = upperGroup.filter(row => row.scores[itemIndex] > 0).length / upperGroup.length;
          const lowerProportion = lowerGroup.filter(row => row.scores[itemIndex] > 0).length / lowerGroup.length;
          itemDiscriminationIndices.set(answerId, upperProportion - lowerProportion);
        });
      }
    }
    answerIds.forEach((answerId, itemIndex) => {
      const itemScores = scoreRows.map(scores => scores[itemIndex]);
      const restScores = scoreRows.map(scores => (
        scores.reduce((total, score, index) => index === itemIndex ? total : total + score, 0)
      ));
      itemRestCorrelations.set(answerId, calculateItemRestCorrelation(itemScores, restScores));
    });
    return {
      completeAttemptCount: completePatterns.length,
      alpha,
      itemDiscriminationIndices,
      itemRestCorrelations
    };
  }
  const exactAnswerVariants = {};

  const correctAnswers = {
    q1a: '123rd Jackson Blvd, Jersey City, NJ 07220',
    q1b: '748-784-1245',
    q1c: '123rd Jackson Blvd, Jersey City, NJ 07220',
    q1d: 'Dr. S.V. Kumar',
    q1e: 'Dr. S.V. Kumar',
    q1f: 'Dr. S.V. Kumar',
    q2aBuyer: 'Dr. Baldwin',
    q2aDate: '01/02/2017',
    q2b: '208-522-8061',
    q2c: 'Zimbi Dental',
    q2d: 'Zimbi Dental, 1400 E. 17th Street, Idaho Falls, ID 83404',
    q2e: 'Zimbi Dental',
    q3: 'True',
    q4aAddress: '425 South Avalon Park Blvd, Suite 500, Orlando, FL 32828',
    q4aTaxId: '820885757',
    q4bAddress: '6415 South Chickasaw Trail, Orlando, Florida 32829 (or FL 32829; Chicksaw spelling accepted)',
    q4bTaxId: '270080079',
    q4c: 'The doctors separated their practices and partnership.',
    q4d: '05/01/2017',
    q5r1initial: '05/20/2010',
    q5r1next: '11/20/2012',
    q5r2initial: '08/19/2010',
    q5r2next: '02/19/2013',
    q5r3last: '05/20/2010',
    q5r3next: '11/20/2012',
    q5r4last: '08/23/2010',
    q5r4next: '02/23/2013',
    q6aTermDate: '03/31/2017',
    q6aEffectiveDate: '04/01/2017',
    q6b: 'No phone number is provided.',
    q7a: '03/01/2016',
    q7b: 'No Thursday appointments. New patients are seen only on Saturdays and alternate Sundays with a prior appointment.',
    q8a: '08/15/2000',
    q8bStartDate: '07/01/1996',
    q8bEndDate: '08/15/2000',
    q9a: '01/01/2016',
    q9bStartDate: '09/01/2010',
    q9bEndDate: '09/12/2014',
    q9c: 'Hindi and Urdu',
    q10a: '2002',
    q10b: '06/15/2006',
    q10c: 'No, because the patient age limit is 0–5 years.'
  };

  function readResults() {
    const raw = localStorage.getItem(RESULTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Saved assessment results are not in the expected format.');
    return parsed;
  }

  function createResultId() {
    return `pdm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function normalizePdmResult(result, id = result && result.id) {
    const score = Number(result && result.score);
    const normalizedScore = Number.isFinite(score) ? score : 0;
    return {
      id: String(id || createResultId()),
      name: typeof result?.name === 'string' && result.name ? result.name : 'Unknown candidate',
      email: typeof result?.email === 'string' ? result.email : '',
      location: typeof result?.location === 'string' ? result.location : '',
      score: normalizedScore,
      total: Number.isFinite(Number(result && result.total)) ? Number(result.total) : TOTAL_POINTS,
      percentage: Number.isFinite(Number(result && result.percentage))
        ? Number(result.percentage)
        : Math.round(normalizedScore / TOTAL_POINTS * 100),
      passed: typeof (result && result.passed) === 'boolean'
        ? result.passed
        : normalizedScore >= PASSING_SCORE,
      submittedAt: Number.isFinite(Number(result && result.submittedAt)) ? Number(result.submittedAt) : 0,
      durationMs: result && result.durationMs !== undefined && result.durationMs !== null
        && Number.isFinite(Number(result.durationMs))
        ? Math.max(0, Number(result.durationMs))
        : null,
      sections: Array.isArray(result && result.sections) ? result.sections : []
    };
  }

  function removeUndefinedValues(value) {
    if (Array.isArray(value)) {
      return value.map(child => child === undefined ? null : removeUndefinedValues(child));
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, child]) => child !== undefined)
          .map(([key, child]) => [key, removeUndefinedValues(child)])
      );
    }
    return value;
  }

  function pdmResultDocument(result, candidateUid) {
    const normalized = normalizePdmResult(result);
    const document = {
      ...normalized,
      sections: normalized.sections.map(section => {
        if (!section || typeof section !== 'object') return section;
        const serializedSection = { ...section };
        if (section.passage && typeof section.passage === 'object') {
          serializedSection.passage = {
            ...section.passage,
            additionalParagraphs: Array.isArray(section.passage.additionalParagraphs)
              ? section.passage.additionalParagraphs.map(paragraph => (
                Array.isArray(paragraph) ? { parts: paragraph } : paragraph
              ))
              : section.passage.additionalParagraphs,
            bullets: Array.isArray(section.passage.bullets)
              ? section.passage.bullets.map(bullet => (
                Array.isArray(bullet) ? { parts: bullet } : bullet
              ))
              : section.passage.bullets
          };
        }
        if (Array.isArray(section.tables)) {
          serializedSection.tables = section.tables.map(table => {
            if (!table || !Array.isArray(table.rows)) return table;
            return {
              ...table,
              rows: table.rows.map(row => ({
                cells: Array.isArray(row)
                  ? row
                  : row && Array.isArray(row.cells)
                    ? row.cells
                    : []
              }))
            };
          });
        }
        return serializedSection;
      }),
      candidateUid
    };
    if (normalized.durationMs === null) delete document.durationMs;
    return removeUndefinedValues(document);
  }

  async function getPdmCandidateUser() {
    if (!candidateAuthPromise) {
      candidateAuthPromise = candidateAuth.authStateReady()
        .then(() => candidateAuth.currentUser || signInAnonymously(candidateAuth).then(credential => credential.user))
        .catch(error => {
          candidateAuthPromise = null;
          throw error;
        });
    }
    return candidateAuthPromise;
  }

  async function savePdmResult(result) {
    const candidateUser = await getPdmCandidateUser();
    await setDoc(doc(candidateDb, 'pdmResults', result.id), pdmResultDocument(result, candidateUser.uid));
  }

  async function migrateLocalPdmResults() {
    const localResults = readResults();
    for (const result of localResults) {
      if (!result || typeof result !== 'object' || result.cloudSynced) continue;
      if (typeof result.id !== 'string' || !result.id) result.id = createResultId();
      const resultReference = doc(adminDb, 'pdmResults', result.id);
      await runTransaction(adminDb, async transaction => {
        const existing = await transaction.get(resultReference);
        if (!existing.exists()) transaction.set(resultReference, pdmResultDocument(result, 'migrated'));
      });
      result.cloudSynced = true;
      localStorage.setItem(RESULTS_KEY, JSON.stringify(localResults));
    }
  }

  function readProgressStore() {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Saved assessment progress is not in the expected format.');
    return parsed;
  }

  function normalize(value) {
    return String(value || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }

  function candidateIdentity(candidate) {
    return `${normalize(candidate.name)}|${String(candidate.email || '').trim().toLowerCase()}`;
  }

  function hasCompletedAssessment(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    return Boolean(normalizedEmail && readResults().some(result =>
      result && String(result.email || '').trim().toLowerCase() === normalizedEmail
    ));
  }

  function formatDateInput(field) {
    const placeholder = field.placeholder;
    const yearDigits = placeholder.includes('MM/DD/YYYY') ? 4 : 2;
    const digitsPerDate = 4 + yearDigits;
    const isRange = placeholder.includes(';') || placeholder.includes(' to ');
    const separator = placeholder.includes(';') ? '; ' : ' to ';
    const digits = field.value.replace(/\D/g, '').slice(0, digitsPerDate * (isRange ? 2 : 1));
    const formatDate = dateDigits => {
      let formatted = dateDigits.slice(0, 2);
      if (dateDigits.length > 2) formatted += `/${dateDigits.slice(2, 4)}`;
      if (dateDigits.length > 4) formatted += `/${dateDigits.slice(4, digitsPerDate)}`;
      return formatted;
    };

    field.value = formatDate(digits.slice(0, digitsPerDate));
    if (isRange && digits.length > digitsPerDate) {
      field.value += separator + formatDate(digits.slice(digitsPerDate));
    }
  }

  function isCorrect(answerId, value) {
    const normalized = normalize(value);
    if (answerId === 'q7b') {
      return /\bno thursday appointments?\b/.test(normalized)
        && /\bpatients\b/.test(normalized)
        && /\bsaturdays?\b/.test(normalized)
        && /\b(?:alternate|alternative|alternating) sundays?\b/.test(normalized)
        && normalized.includes('prior appointment');
    }
    const exactVariants = exactAnswerVariants[answerId];
    if (exactVariants) return exactVariants.includes(normalized);
    const options = answers[answerId];
    return Boolean(normalized && options && options.some(requiredTerms => requiredTerms.every(term => normalized.includes(normalize(term)))));
  }

  function getSavedAnswerCorrections(result) {
    if (!Array.isArray(result.sections)) return null;
    let scoreIncrease = 0;
    const sections = result.sections.map((section, sectionIndex) => {
      if (!section || !Array.isArray(section.questions)) return section;
      return {
        ...section,
        questions: section.questions.map((item, itemIndex) => {
          if (!item || item.correct !== false) return item;
          const answerId = item.answerId
            || (sectionIndex === 1 && itemIndex === 4 ? 'q2d' : '')
            || (sectionIndex === 3 && itemIndex === 0 ? 'q4aAddress' : '')
            || (sectionIndex === 3 && itemIndex === 2 ? 'q4bAddress' : '')
            || (sectionIndex === 3 && itemIndex === 4 ? 'q4c' : '')
            || (sectionIndex === 6 && itemIndex === 1 ? 'q7b' : '');
          if (answerId !== 'q2d' && answerId !== 'q4aAddress' && answerId !== 'q4bAddress' && answerId !== 'q4c' && answerId !== 'q7b') return item;
          if (!isCorrect(answerId, item.answer)) return item;
          scoreIncrease += answerId === 'q4aAddress' || answerId === 'q4bAddress' ? 0.5 : 1;
          return { ...item, correct: true, correctAnswer: correctAnswers[answerId] };
        })
      };
    });

    const score = Number(result.score);
    const total = Number(result.total);
    if (!scoreIncrease || !Number.isFinite(score) || !Number.isFinite(total) || total <= 0) return null;
    const correctedScore = Math.min(total, score + scoreIncrease);
    return {
      score: correctedScore,
      percentage: Math.round(correctedScore / total * 100),
      passed: correctedScore >= PASSING_SCORE,
      sections
    };
  }

  function formatDate(value) {
    return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatDateTime(value) {
    return new Date(value).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function formatTime(value) {
    return new Date(value).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function formatDuration(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Not recorded';
    const totalSeconds = Math.floor(Math.max(0, Number(value)) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes} min ${seconds} sec`;
  }

  function toExcelDateCell(value, style) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return { value: 'Not recorded' };
    const serial = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000 + 25569;
    return { value: serial, style };
  }

  function toExcelTimeCell(value, style) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return { value: 'Not recorded' };
    const seconds = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
    return { value: seconds / 86400, style };
  }

  function createXlsxBlob(rows) {
    const xmlEscape = value => String(value ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
    const columnName = index => {
      let value = index + 1;
      let name = '';
      while (value > 0) {
        value -= 1;
        name = String.fromCharCode(65 + value % 26) + name;
        value = Math.floor(value / 26);
      }
      return name;
    };
    const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>${rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => {
          const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
          const cell = value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'value')
            ? value
            : { value };
          const style = Number.isInteger(cell.style) ? ` s="${cell.style}"` : '';
          return typeof cell.value === 'number' && Number.isFinite(cell.value)
            ? `<c r="${reference}"${style}><v>${cell.value}</v></c>`
            : `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cell.value)}</t></is></c>`;
        }).join('')}</row>`).join('')}</sheetData>
      </worksheet>`;
    const files = [
      {
        name: '[Content_Types].xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          '</Types>'
      },
      {
        name: '_rels/.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '</Relationships>'
      },
      {
        name: 'xl/workbook.xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<sheets><sheet name="Assessment Results" sheetId="1" r:id="rId1"/></sheets>' +
          '</workbook>'
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          '</Relationships>'
      },
      { name: 'xl/worksheets/sheet1.xml', content: worksheet },
      {
        name: 'xl/styles.xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
          '<numFmts count="2"><numFmt numFmtId="164" formatCode="mmm d, yyyy"/><numFmt numFmtId="165" formatCode="h:mm AM/PM"/></numFmts>' +
          '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
          '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
          '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
          '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
          '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
          '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
          '</styleSheet>'
      }
    ];
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;
    const crc32 = bytes => {
      let crc = 0xFFFFFFFF;
      for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
    };
    files.forEach(file => {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = encoder.encode(file.content);
      const checksum = crc32(dataBytes);
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const localView = new DataView(localHeader.buffer);
      localView.setUint32(0, 0x04034B50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, 0, true);
      localView.setUint16(12, 33, true);
      localView.setUint32(14, checksum, true);
      localView.setUint32(18, dataBytes.length, true);
      localView.setUint32(22, dataBytes.length, true);
      localView.setUint16(26, nameBytes.length, true);
      localView.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);
      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const centralView = new DataView(centralHeader.buffer);
      centralView.setUint32(0, 0x02014B50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, 0, true);
      centralView.setUint16(14, 33, true);
      centralView.setUint32(16, checksum, true);
      centralView.setUint32(20, dataBytes.length, true);
      centralView.setUint32(24, dataBytes.length, true);
      centralView.setUint16(28, nameBytes.length, true);
      centralView.setUint16(30, 0, true);
      centralView.setUint16(32, 0, true);
      centralView.setUint16(34, 0, true);
      centralView.setUint16(36, 0, true);
      centralView.setUint32(38, 0, true);
      centralView.setUint32(42, localOffset, true);
      centralHeader.set(nameBytes, 46);
      centralParts.push(centralHeader);
      localOffset += localHeader.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce((total, part) => total + part.length, 0);
    const endRecord = new Uint8Array(22);
    const endView = new DataView(endRecord.buffer);
    endView.setUint32(0, 0x06054B50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, localOffset, true);
    endView.setUint16(20, 0, true);
    return new Blob([...localParts, ...centralParts, endRecord], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  function dateFilterValue(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  const legacyAnswerIdsBySection = [
    ['q1a', 'q1b', 'q1c', 'q1d', 'q1e', 'q1f'],
    ['q2aBuyer', 'q2aDate', 'q2b', 'q2c', 'q2d', 'q2e'],
    ['q3'],
    ['q4aAddress', 'q4aTaxId', 'q4bAddress', 'q4bTaxId', 'q4c', 'q4d'],
    ['q5r1initial', 'q5r1last', 'q5r1next', 'q5r2initial', 'q5r2last', 'q5r2next', 'q5r3initial', 'q5r3last', 'q5r3next', 'q5r4initial', 'q5r4last', 'q5r4next'],
    ['q6aTermDate', 'q6aEffectiveDate', 'q6b'],
    ['q7a', 'q7b'],
    ['q8a', 'q8bStartDate', 'q8bEndDate'],
    ['q9a', 'q9bStartDate', 'q9bEndDate', 'q9c'],
    ['q10a', 'q10b', 'q10c']
  ];
  function buildReportHtml(result) {
    const logoUrl = escapeHtml(new URL('sagility-logo.png', window.location.href).href);
    const hasAnswers = Array.isArray(result.sections) && result.sections.length > 0;
    const hasUngradedAnswers = hasAnswers && result.sections.some(section =>
      section.questions.some(item => typeof item.correct !== 'boolean')
    );
    const renderAnswerMark = correct => `
      <svg class="answer-mark ${correct ? 'answer-mark-correct' : 'answer-mark-incorrect'}" viewBox="0 0 24 24" role="img" aria-label="${correct ? 'Correct' : 'Incorrect'}">
        <title>${correct ? 'Correct' : 'Incorrect'}</title>
        <path d="${correct ? 'M4 12.5l5 5L20 6.5' : 'M5 5l14 14M19 5L5 19'}"></path>
      </svg>`;
    const renderCorrectAnswer = (item, fallbackAnswerId) => {
      if (item.correct !== false) return '';
      const answerId = item.answerId || fallbackAnswerId;
      const correctAnswer = answerId === 'q9c' || answerId === 'q2d'
        ? correctAnswers[answerId]
        : item.correctAnswer || correctAnswers[answerId];
      return correctAnswer
        ? `<p class="correct-answer"><strong>Correct Answer:</strong> ${escapeHtml(correctAnswer)}</p>`
        : '';
    };
    const groupedQuestionPrompts = {
      q2aBuyer: 'a. Who purchased Dr. Stosich’s practice and when?',
      q2aDate: 'a. Who purchased Dr. Stosich’s practice and when?'
    };
    const getQuestionPrompt = (item, fallbackAnswerId) => {
      const answerId = item.answerId || fallbackAnswerId;
      const prompt = String(item.prompt || 'Answer');
      const groupedPrompt = groupedQuestionPrompts[answerId];
      return groupedPrompt && !prompt.includes(groupedPrompt)
        ? `${groupedPrompt} — ${prompt}`
        : prompt;
    };
    const addThirtyMonths = value => {
      const match = String(value || '').match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
      if (!match) return '';
      const month = Number(match[1]) + 30;
      const year = 2000 + Number(match[3]) + Math.floor((month - 1) / 12);
      return `${String((month - 1) % 12 + 1).padStart(2, '0')}/${match[2]}/${String(year).slice(-2)}`;
    };
    const getLegacyCredentialingTable = section => {
      const rows = new Map();
      section.questions.forEach(item => {
        const promptParts = String(item.prompt || '').split(';').map(part => part.trim());
        const activity = promptParts[0] && promptParts[0].match(/^A:\s*(.*)$/i);
        const columnB = promptParts[1] && promptParts[1].match(/^B.*?:\s*(.*)$/i);
        const columnC = promptParts[2] && promptParts[2].match(/^C.*?:\s*(.*)$/i);
        const answerColumn = String(item.prompt || '').match(/\b(Initial|Last|Next)\s+Credentialing\s+Date/i);
        if (!activity || !columnB || !columnC || !answerColumn) return;

        const key = JSON.stringify([activity[1], columnB[1], columnC[1]]);
        if (!rows.has(key)) {
          rows.set(key, {
            activity: activity[1],
            columnB: columnB[1],
            columnC: columnC[1],
            initial: '',
            last: '',
            next: ''
          });
        }
        const row = rows.get(key);
        const answerKey = answerColumn[1].toLowerCase();
        const isInitial = row.activity.toLowerCase() === 'initial';
        const sourceDate = isInitial ? row.columnB : row.columnC;
        const expectedAnswer = answerKey === 'initial' && isInitial
          ? row.columnB
          : answerKey === 'last' && !isInitial
            ? row.columnC
            : answerKey === 'next'
              ? addThirtyMonths(sourceDate)
              : '';
        row[answerKey] = { text: item.answer, correct: item.correct, correctAnswer: expectedAnswer };
      });

      if (rows.size === 0) return [];
      return [{
        headers: ['A', 'B (MM/DD/YY)', 'C (MM/DD/YY)', 'D (MM/DD/YY)', 'Initial Credentialing Date (MM/DD/YY)', 'Last Credentialing Date (MM/DD/YY)', 'Next Credentialing Date (MM/DD/YY)'],
        rows: [...rows.values()].map(row => [
          { text: row.activity },
          { text: row.columnB },
          { text: row.columnC },
          { text: 'Not recorded' },
          typeof row.initial === 'object' ? row.initial : { text: row.initial },
          typeof row.last === 'object' ? row.last : { text: row.last },
          typeof row.next === 'object' ? row.next : { text: row.next }
        ])
      }];
    };
    const getGroupedCredentialingRules = rules => {
      const groups = [];
      let currentGroup = null;
      let hasUngroupedItems = false;
      (rules.items || []).forEach(item => {
        const text = String(item || '').trim();
        if (/^If column A has (?:Initials|Reappointment)\s*:?\s*$/i.test(text)) {
          currentGroup = { heading: text.replace(/:?\s*$/, ''), items: [] };
          groups.push(currentGroup);
        } else if (currentGroup) {
          currentGroup.items.push(text);
        } else {
          hasUngroupedItems = true;
        }
      });
      return !hasUngroupedItems && groups.length === 2 && groups.every(group => group.items.length > 0)
        ? groups
        : null;
    };
    const renderTable = table => `
      <div class="report-table-wrap">
        <table class="report-answer-table">
          <thead><tr>${table.headers.map(header => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead>
          <tbody>${table.rows.map(row => {
            const cells = Array.isArray(row) ? row : row && Array.isArray(row.cells) ? row.cells : [];
            return `
            <tr>${cells.map(cell => {
              const value = cell && typeof cell === 'object' ? cell : { text: cell };
              return `<td>${typeof value.correct === 'boolean' ? `<strong>Applicant Answer:</strong> ${escapeHtml(value.text)}` : escapeHtml(value.text)}${typeof value.correct === 'boolean' ? renderAnswerMark(value.correct) : ''}${renderCorrectAnswer(value)}</td>`;
            }).join('')}</tr>
          `;
          }).join('')}</tbody>
        </table>
      </div>`;
    const renderPassageParts = value => {
      const parts = value && !Array.isArray(value) && Array.isArray(value.parts)
        ? value.parts
        : value;
      return Array.isArray(parts)
        ? parts.map(part => part && part.bold
          ? `<strong>${escapeHtml(part.text)}</strong>`
          : escapeHtml(part && part.text)).join('')
        : escapeHtml(parts || '');
    };
    const makePassageParts = (text, boldTerms) => {
      let parts = [{ text, bold: false }];
      boldTerms.forEach(term => {
        parts = parts.flatMap(part => {
          if (part.bold) return [part];
          const index = part.text.indexOf(term);
          if (index < 0) return [part];
          return [
            { text: part.text.slice(0, index), bold: false },
            { text: term, bold: true },
            { text: part.text.slice(index + term.length), bold: false }
          ].filter(piece => piece.text);
        });
      });
      return parts;
    };
    const getPassage = (section, sectionIndex) => {
      if (sectionIndex === 1) {
        return {
          heading: '',
          introduction: makePassageParts('Dr. Baldwin purchased Dr. Stosich’s practice on 01/02/2017. The bill of sale was included in the submitted information. Dr. Stosich remains an employee of the practice.', []),
          bullets: [],
          additionalParagraphs: [
            makePassageParts('Zimbi Dental is the new name of the practice. Dr. Baldwin has obtained a new Tax Identification Number (TIN) for this practice, which is 526879562. The National Provider Identifier (NPI) for this practice is 1821260555.', []),
            makePassageParts('Dr. Baldwin has a separate practice in Blackfoot, Idaho. There are no shared location numbers, Tax IDs, or billing information between these two practices.', []),
            makePassageParts('Zimbi Dental\n1400 E. 17th Street\nIdaho Falls, ID 83404\n208-522-8061', [])
          ]
        };
      }
      if (sectionIndex === 0) {
        return {
          heading: '',
          introduction: makePassageParts('Dr. John Kennedy and Dr. S.V. Kumar are exchanging offices. The changeover is scheduled to take place on 01/01/2017. Please update your system on 12/31/2016 to reflect the following changes:', []),
          bullets: [],
          additionalParagraphs: [
            makePassageParts('Dr. S.V. Kumar will be working at 12th Main St, Newark, NY 10001, and Dr. John Kennedy will be working at 123rd Jackson Blvd, Jersey City, NJ 07220.', []),
            makePassageParts('Both doctors will continue using their existing billing address: P.O. Box 1234, New York, NY 10001.', []),
            makePassageParts('Please ensure that your website reflects the following contact information: Until 12/31/2016, Dr. John Kennedy can be reached at 748-784-1245, and Dr. S.V. Kumar can be reached at 800-784-1248. On 01/01/2017, they will exchange phone numbers.', [])
          ]
        };
      }
      if (section.passage && Array.isArray(section.passage.bullets)) return section.passage;
      if (!section.context) return null;
      return null;
    };
    const renderContext = (section, sectionIndex) => {
      let context = String(section.context || '');
      if (sectionIndex === 2) {
        context = 'Effective 01/01/2017, Dr. Damion Williams will be working at our office located at 1145 Rinehart Rd, Sanford, FL 32771.\n\nThank you. If you have any questions, please feel free to contact us at 407-330-4074.';
      } else if (sectionIndex === 3) {
        context = [
          'Upon receiving the claim payment at my office, I noticed that our dentist’s name and address were recorded incorrectly.',
          'The correct information is Marc R. Chapkis, DMD, practicing at 425 South Avalon Park Blvd, Suite 500, Orlando, Florida 32828, under Tax ID 820885757.',
          'Dr. Marc R. Chapkis should be the only dentist associated with this Tax ID and should practice exclusively at the address listed above.',
          'Effective 05/01/2017, he no longer practices at 6415 South Chickasaw Trail, Orlando, Florida 32829. Dr. Michael Morra should not be associated with our new Tax ID 820885757.',
          'The new Tax ID was obtained because the doctors separated their practices and partnership. Both doctors previously practiced at both locations under Tax ID 270080079. Effective 05/01/2017, Dr. Marc R. Chapkis began practicing exclusively at the new location under Tax ID 820885757.',
          'Attached is the incorrect letter I received. Please make the necessary corrections as soon as possible.\nPlease contact me by phone or email to discuss the corrections and confirm that the information has been properly updated.',
          'Phone Number: 407-249-9292\nEmail: Avalon@dentistryoforlondo.com'
        ].join('\n\n');
      }
      let scenarios = Array.isArray(section.scenarios) ? section.scenarios : [];
      const passage = getPassage(section, sectionIndex);
      if (passage) context = '';
      const rules = getReportRules(section);
      if (rules) context = '';
      if (!scenarios.length) {
        const scenarioStart = /(?:^|\n)((?:[A-Z]|\d+)\)\s)/.exec(context);
        if (scenarioStart) {
          const start = scenarioStart.index + scenarioStart[0].length - scenarioStart[1].length;
          const scenarioText = context.slice(start);
          scenarios = /^[A-Z]\)/.test(scenarioText)
            ? scenarioText.split(/\n\s*(?=[A-Z]\)\s)/).filter(Boolean)
            : [scenarioText];
          context = context.slice(0, start).trim();
        }
      }
      const formattedContext = escapeHtml(context).replace(/Scenario:/g, '<strong>Scenario:</strong>');
      const scenarioHtml = scenarios.length
        ? `<div class="report-context-scenarios">${scenarios.flatMap(scenario => String(scenario).split(/\n{2,}/).filter(Boolean).map(paragraph => `<p>${escapeHtml(paragraph)}</p>`)).join('')}</div>`
        : '';
      const groupedRules = rules
        ? Array.isArray(rules.groups) ? rules.groups : getGroupedCredentialingRules(rules)
        : null;
      const ruleItemsHtml = rules
        ? Array.isArray(rules.groups)
          ? groupedRules.map(group => `<div class="report-rule-group"><strong>${escapeHtml(group.heading)}</strong><ul>${group.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`).join('')
          : groupedRules
          ? `<ul>${groupedRules.map(group => `<li><strong>${escapeHtml(group.heading)}:</strong><ol>${group.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ol></li>`).join('')}</ul>`
          : `<ul>${rules.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
        : '';
      const rulesHtml = rules
        ? `<div class="report-rule-list">${rules.heading && rules.heading !== section.title ? `<strong>${escapeHtml(rules.heading)}</strong>` : ''}${rules.note ? `<p class="report-rule-note">${escapeHtml(rules.note)}</p>` : ''}${ruleItemsHtml}</div>`
        : '';
      const hideLegacyPassageHeading = (sectionIndex === 0 && /^Passage:$/i.test(passage && passage.heading || ''))
        || (sectionIndex === 1 && /^Revised:$/i.test(passage && passage.heading || ''));
      const passageHeading = passage && passage.heading && !hideLegacyPassageHeading
        ? `<h3>${escapeHtml(passage.heading)}</h3>`
        : '';
      const passageHtml = passage
        ? `<div class="report-passage">${passageHeading}<p>${renderPassageParts(passage.introduction)}</p>${(passage.additionalParagraphs || []).map(paragraph => `<p>${renderPassageParts(paragraph)}</p>`).join('')}${passage.bullets.length ? `<ul>${passage.bullets.map(bullet => `<li>${renderPassageParts(bullet)}</li>`).join('')}</ul>` : ''}</div>`
        : '';
      return `${context ? `<p class="context">${formattedContext}</p>` : ''}${passageHtml}${rulesHtml}${scenarioHtml}`;
    };
    const getReportRules = section => {
      if (section.rules && Array.isArray(section.rules.items)) return section.rules;
      const lines = String(section.context || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (!/^5\)/.test(String(section.title || '')) || !/^Rules:?$/i.test(lines[0] || '') || lines.length < 3) return null;
      return {
        heading: lines[0],
        items: lines.slice(1, -1),
        footer: lines[lines.length - 1]
      };
    };
    const getLegacySectionSeven = section => {
      const context = String(section.context || '').trim();
      if (!context || /Scenario:/i.test(context)) return section;
      const sharedRules = String(result.sections[5] && result.sections[5].context || '')
        .split(/\n\s*Scenario:/i)[0]
        .trim();
      if (!sharedRules) return section;
      return {
        ...section,
        title: section.title || 'Rules:',
        context: `${sharedRules}\n\nScenario:`,
        scenarios: [context]
      };
    };
    const getLegacyEducationScenarios = section => {
      const scenarios = Array.isArray(section.scenarios) ? section.scenarios : [];
      if (!Array.isArray(section.questions)
        || section.questions.some(item => item && item.scenario)
        || scenarios.length !== 3
        || section.questions.length < 8) return section;
      const scenariosByQuestion = new Map([
        [0, scenarios[0]],
        [3, scenarios[1]],
        [7, scenarios[2]]
      ]);
      return {
        ...section,
        scenarios: [],
        questions: section.questions.map((item, index) => scenariosByQuestion.has(index)
          ? { ...item, scenario: scenariosByQuestion.get(index) }
          : item)
      };
    };
    const sectionsHtml = hasAnswers
      ? result.sections.map((savedSection, sectionIndex) => {
        let section = sectionIndex === 6 ? getLegacySectionSeven(savedSection) : savedSection;
        if (sectionIndex === 7) section = getLegacyEducationScenarios(section);
        const tables = Array.isArray(section.tables) && section.tables.length
          ? section.tables
          : getLegacyCredentialingTable(section);
        const tableInstruction = section.tableInstruction || (getReportRules(section) && getReportRules(section).footer) || '';
        const content = tables.length
          ? `${tableInstruction ? `<p class="report-table-instruction">${escapeHtml(tableInstruction)}</p>` : ''}${tables.map(renderTable).join('')}`
          : section.questions.map((item, itemIndex) => `
            ${item.scenario ? `<div class="report-context-scenarios"><p>${escapeHtml(item.scenario)}</p></div>` : ''}
            <article class="question-answer">
              <h3>${escapeHtml(getQuestionPrompt(item, legacyAnswerIdsBySection[sectionIndex] && legacyAnswerIdsBySection[sectionIndex][itemIndex]))}${typeof item.correct === 'boolean' ? renderAnswerMark(item.correct) : ''}</h3>
              <p><strong>Applicant Answer:</strong> ${escapeHtml(item.answer || 'No answer provided')}</p>
              ${renderCorrectAnswer(item, legacyAnswerIdsBySection[sectionIndex] && legacyAnswerIdsBySection[sectionIndex][itemIndex])}
            </article>
          `).join('');
        const sectionNumber = section.number || String(sectionIndex + 1).padStart(2, '0');
        const sectionTitle = String(section.title || '').replace(/^\s*\d+\)\s*/, '');
        return `
          <section class="report-section">
            <div class="report-section-heading">
              <span class="report-section-number">${escapeHtml(sectionNumber)}</span>
              <h2>${escapeHtml(sectionTitle)}</h2>
              ${section.marks ? `<b class="report-section-marks">${escapeHtml(section.marks)}</b>` : ''}
            </div>
            ${renderContext(section, sectionIndex)}
            ${content}
          </section>`;
      }).join('')
      : '<p class="notice">Answers were not saved for this older attempt, so only its result details are available.</p>';
    const gradingNotice = hasUngradedAnswers
      ? '<p class="notice">Answer-level checkmarks are unavailable for this older attempt. New submissions include them.</p>'
      : '';

    return `<!doctype html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>PDM Assessment - ${escapeHtml(result.name)}</title>
        <style>
          * { box-sizing: border-box; }
          body { max-width: 900px; margin: 0 auto; padding: 32px; color: #23364a; font: 16px/1.55 "Segoe UI", Arial, sans-serif; }
          h1 { margin: 0; color: #18395d; font-size: 30px; }
          h2 { margin: 0 0 10px; color: #1e3c5a; font-size: 21px; }
          h3 { margin: 0 0 6px; color: #35495e; font-size: 16px; }
          .toolbar { display: flex; gap: 10px; margin-bottom: 20px; }
          .toolbar button { padding: 10px 16px; border: 0; border-radius: 6px; background: #1767a8; color: white; font-size: 16px; font-weight: bold; cursor: pointer; }
          .toolbar button:disabled { cursor: wait; opacity: .6; }
          .toolbar .back-button { border: 1px solid #cbd6e1; background: #f7f9fb; color: #354c63; }
          .report-header { display: flex; align-items: center; gap: 22px; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 2px solid #dce5ed; }
          .report-logo { display: block; width: 170px; height: auto; object-fit: contain; }
          .report-eyebrow { margin: 0 0 4px; color: #197c77; font-size: 11px; font-weight: bold; letter-spacing: 1.4px; }
          .creator-credit { margin: 4px 0 0; color: #18395d; font: 700 16px/1.3 Arial, sans-serif; text-align: left; }
          .report-instruction-banner { margin: 0 0 16px; padding: 10px 12px; border: 1px solid #dde6ef; border-left: 4px solid #1767a8; border-radius: 5px; background: #fff; color: #1d2b3d; line-height: 1.35; }
          .report-instruction-banner p { margin: 0; }
          .report-instruction-banner p + p { margin-top: 2px; }
          .report-instruction-banner mark { padding: 0 2px; background: #fff200; color: #1d2b3d; }
          .summary { margin: 20px 0 28px; padding: 16px; border: 1px solid #dce5ed; border-radius: 8px; background: #f7fafc; }
          .summary p { margin: 5px 0; }
          .report-section { margin: 24px 0; padding-top: 16px; border-top: 2px solid #dce5ed; }
          .report-section-heading { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
          .report-section-number { display: grid; flex: 0 0 36px; width: 36px; height: 36px; place-items: center; border-radius: 10px; background: #e8f2f8; color: #1767a8; font-weight: 800; }
          .report-section-heading h2 { flex: 1 1 auto; min-width: 0; margin: 4px 0 0; }
          .report-section-marks { padding: 6px 10px; border-radius: 99px; background: #f0f5f8; color: #4c6176; font-size: 14px; white-space: nowrap; }
          .context { margin: 5px 0 16px; color: #53677d; white-space: pre-line; }
          .report-passage { margin: 5px 0 16px; color: #53677d; line-height: 1.6; }
          .report-passage h3 { margin: 0 0 7px; color: #18395d; font-size: 15px; }
          .report-passage p { margin: 0 0 8px; white-space: pre-line; }
          .report-passage ul { display: grid; gap: 5px; margin: 0; padding-left: 22px; }
          .report-passage strong { color: #30475f; font-weight: 700; }
          .report-rule-list { margin: 0 0 18px; color: #40566d; line-height: 1.65; }
          .report-rule-list > ul { display: grid; gap: 7px; margin: 9px 0 16px; padding-left: 26px; }
          .report-rule-list ol { display: grid; gap: 3px; margin: 4px 0 2px; padding-left: 24px; }
          .report-rule-group { margin: 0 0 12px; }
          .report-rule-group > strong { display: block; margin-bottom: 5px; }
          .report-rule-group > ul { display: grid; gap: 5px; margin: 0; padding-left: 26px; }
          .report-rule-note { margin: 7px 0; }
          .report-table-instruction { margin: 0 0 10px; color: #40566d; font-weight: bold; }
          .report-context-scenarios { margin: 0 0 18px; padding: 8px 0 8px 16px; border-left: 3px solid #d5e3ec; color: #40566d; line-height: 1.65; }
          .report-context-scenarios p { margin: 0 0 13px; }
          .report-context-scenarios p:last-child { margin-bottom: 0; }
          .question-answer { margin: 12px 0; padding: 12px 14px; border: 1px solid #e1e8ef; border-radius: 7px; break-inside: avoid; }
          .question-answer p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
          .correct-answer { margin: 7px 0 0 !important; color: #a63b2c; font-size: 14px; }
          .report-table-wrap { width: 100%; overflow-x: auto; }
          .report-answer-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 11px; }
          .report-answer-table th, .report-answer-table td { padding: 7px 5px; border: 1px solid #dce5ed; text-align: center; overflow-wrap: anywhere; }
          .report-answer-table th { background: #edf4f8; color: #445b70; }
          .report-answer-table tbody tr { break-inside: avoid; }
          .report-answer-table .correct-answer { font-size: 9px; text-align: left; }
          .answer-mark { float: right; width: 22px; height: 22px; margin-left: 12px; overflow: visible; }
          .answer-mark path { fill: none; stroke-width: 2.8; stroke-linecap: round; stroke-linejoin: round; }
          .answer-mark-correct path { stroke: #207346; }
          .answer-mark-incorrect path { stroke: #b42318; }
          .report-answer-table .answer-mark { display: inline-block; float: none; width: 15px; height: 15px; margin: 0 0 0 3px; vertical-align: middle; }
          .notice { padding: 12px; background: #fff5e5; color: #72521c; }
          @media print {
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            body { max-width: none; padding: 0; }
            .toolbar { display: none; }
            .report-header { break-inside: avoid; }
          }
          @media (max-width: 560px) {
            body { padding: 20px; }
            .report-header { align-items: flex-start; flex-direction: column; gap: 12px; }
            .report-logo { width: 145px; }
          }
        </style>
      </head>
      <body>
        <div class="toolbar">
          <button id="downloadReportButton" type="button" disabled>Download PDF</button>
        </div>
        <header class="report-header">
          <img id="reportLogo" class="report-logo" src="${logoUrl}" alt="Sagility logo">
          <div><p class="report-eyebrow">CANDIDATE PERFORMANCE REPORT</p><h1>PDM Assessment Result</h1><p class="creator-credit">Created by: Richiel Caña</p></div>
        </header>
        <div class="report-instruction-banner" role="note">
          <p><strong>Read each comprehension passage carefully and answer the questions based on the information and rules provided.</strong></p>
          <p><strong>Note:</strong> <mark>Use MM/DD/YYYY for all dates.</mark></p>
        </div>
        <p id="logoLoadNotice" class="notice" role="alert" hidden>The Sagility logo could not be loaded, so the PDF download is unavailable.</p>
        <div class="summary">
          <p><strong>Candidate:</strong> ${escapeHtml(result.name)}</p>
          <p><strong>Email:</strong> ${escapeHtml(result.email || 'Not recorded')}</p>
          <p><strong>Location:</strong> ${escapeHtml(result.location)}</p>
          <p><strong>Time finished:</strong> ${escapeHtml(formatDateTime(result.submittedAt))}</p>
          <p><strong>Time spent:</strong> ${escapeHtml(formatDuration(result.durationMs))} (35 min limit)</p>
          <p><strong>Score:</strong> ${escapeHtml(result.score)} / ${TOTAL_POINTS} (${escapeHtml(result.percentage)}%)</p>
          <p><strong>Result:</strong> ${result.passed ? 'Passed' : 'Not passed'}</p>
        </div>
        ${gradingNotice}
        ${sectionsHtml}
        <script>
          const logo = document.getElementById('reportLogo');
          const downloadButton = document.getElementById('downloadReportButton');
          const logoNotice = document.getElementById('logoLoadNotice');
          const updateLogoStatus = () => {
            const loaded = logo.complete && logo.naturalWidth > 0;
            downloadButton.disabled = !loaded;
            logoNotice.hidden = loaded;
          };
          logo.addEventListener('load', updateLogoStatus);
          logo.addEventListener('error', updateLogoStatus);
          updateLogoStatus();
          downloadButton.addEventListener('click', () => {
            if (logo.complete && logo.naturalWidth > 0) window.print();
            else updateLogoStatus();
          });
        </script>
      </body>
      </html>`;
  }

  function openResultReport(result) {
    const dialog = document.createElement('dialog');
    dialog.className = 'pdm-report-dialog';
    dialog.setAttribute('aria-label', `Assessment result for ${result.name}`);

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'pdm-report-dialog-close';
    closeButton.textContent = 'Close';
    closeButton.addEventListener('click', () => dialog.close());

    const reportFrame = document.createElement('iframe');
    reportFrame.className = 'pdm-report-dialog-frame';
    reportFrame.title = `Assessment result report for ${result.name}`;
    reportFrame.srcdoc = buildReportHtml(result);

    const opener = document.activeElement;
    dialog.append(closeButton, reportFrame);
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function showMessage(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function showSuccessMessage(element, message) {
    element.textContent = message;
    element.className = 'notice notice-success';
    element.hidden = false;
  }

  async function initResults() {
    const tbody = document.getElementById('resultsBody');
    const emptyState = document.getElementById('emptyState');
    const filterEmptyState = document.getElementById('filterEmptyState');
    const candidateFilter = document.getElementById('candidateFilter');
    const resultFilter = document.getElementById('resultFilter');
    const dateFilter = document.getElementById('dateFilter');
    const locationFilter = document.getElementById('locationFilter');
    const exportButton = document.getElementById('exportResults');
    const selectAllButton = document.getElementById('selectAllResults');
    const deleteButton = document.getElementById('deleteSelectedResults');
    const selectionEnabled = Boolean(selectAllButton && deleteButton);
    const resultsPagination = document.getElementById('resultsPagination');
    const resultsPreviousPage = document.getElementById('resultsPreviousPage');
    const resultsPageStatus = document.getElementById('resultsPageStatus');
    const resultsNextPage = document.getElementById('resultsNextPage');
    const RESULTS_PER_PAGE = 10;
    const loading = document.getElementById('resultsLoading');
    const message = document.getElementById('resultsMessage');
    emptyState.hidden = true;
    let results = [];
    let migrationFailed = false;
    let regradingSavedAnswers = false;
    let regradeFailed = false;
    const selectedResults = new Set();
    let visibleResults = [];
    let filteredResultsForExport = [];
    let visibleCheckboxes = [];
    let currentPage = 1;
    let itemDifficultyItems = [];
    const leaveWarningToggle = document.getElementById('leaveWarningToggle');
    const warningSettingStatus = document.getElementById('warningSettingStatus');
    const copyPasteToggle = document.getElementById('copyPasteToggle');
    const copyPasteSettingStatus = document.getElementById('copyPasteSettingStatus');
    const analyticsSampleSize = document.getElementById('analyticsSampleSize');
    const analyticsFormulaToggle = document.getElementById('analyticsFormulaToggle');
    const analyticsFormulaPanel = document.getElementById('analyticsFormulaPanel');
    const standardDeviationMeaning = document.getElementById('standardDeviationMeaning');
    const standardDeviationLevel = document.getElementById('standardDeviationLevel');
    const itemAnalysisToggle = document.getElementById('itemAnalysisToggle');
    const itemAnalysisTableSection = document.getElementById('itemAnalysisTableSection');
    const itemRateFilterButton = document.getElementById('itemRateFilterButton');
    const itemRateFilterDialog = document.getElementById('itemRateFilterDialog');
    const closeItemRateFilterDialog = document.getElementById('closeItemRateFilterDialog');
    const itemRateFilterSummary = document.getElementById('itemRateFilterSummary');
    const itemRateFilteredItemsBody = document.getElementById('itemRateFilteredItemsBody');
    const itemReliabilityAlpha = document.getElementById('itemReliabilityAlpha');
    const itemReliabilityInterpretation = document.getElementById('itemReliabilityInterpretation');
    const itemReliabilitySample = document.getElementById('itemReliabilitySample');
    const itemRateBandButtons = [...document.querySelectorAll('.item-rate-band-filter')];
    const scoreDistributionChart = document.getElementById('scoreDistributionChart');
    const scoreDistributionAxisLabel = document.getElementById('scoreDistributionAxisLabel');
    const scoreDistributionEmpty = document.getElementById('scoreDistributionEmpty');
    const scoreDistributionDetail = document.getElementById('scoreDistributionDetail');
    const scoreDistributionDetailTitle = document.getElementById('scoreDistributionDetailTitle');
    const scoreDistributionDetailSummary = document.getElementById('scoreDistributionDetailSummary');
    const scoreDistributionDetailBody = document.getElementById('scoreDistributionDetailBody');
    const itemAnalysisBody = document.getElementById('itemAnalysisBody');
    const itemAnalysisEmpty = document.getElementById('itemAnalysisEmpty');
    const itemAnalysisTableWrap = document.getElementById('itemAnalysisTableWrap');
    const itemCorrectChartWrap = document.getElementById('itemCorrectChartWrap');
    const itemCorrectChartScale = document.getElementById('itemCorrectChartScale');
    const itemCorrectChart = document.getElementById('itemCorrectChart');
    const itemCorrectCountFilter = document.getElementById('itemCorrectCountFilter');
    const clearItemCorrectCountFilter = document.getElementById('clearItemCorrectCountFilter');
    const itemIncorrectCountFilter = document.getElementById('itemIncorrectCountFilter');
    const clearItemIncorrectCountFilter = document.getElementById('clearItemIncorrectCountFilter');
    const itemAnalysisFilterStatus = document.getElementById('itemAnalysisFilterStatus');
    const itemAnalysisFilterEmpty = document.getElementById('itemAnalysisFilterEmpty');
    const itemQuestionDetail = document.getElementById('itemQuestionDetail');
    const itemQuestionDetailSection = document.getElementById('itemQuestionDetailSection');
    const itemQuestionDetailTitle = document.getElementById('itemQuestionDetailTitle');
    const itemQuestionDetailPrompt = document.getElementById('itemQuestionDetailPrompt');
    const itemQuestionDetailCorrect = document.getElementById('itemQuestionDetailCorrect');
    const itemQuestionDetailIncorrect = document.getElementById('itemQuestionDetailIncorrect');
    const itemQuestionDetailCorrectRate = document.getElementById('itemQuestionDetailCorrectRate');
    const itemQuestionDetailIncorrectRate = document.getElementById('itemQuestionDetailIncorrectRate');
    const itemQuestionDetailNoAnswer = document.getElementById('itemQuestionDetailNoAnswer');
    const itemQuestionDetailNoAnswerRate = document.getElementById('itemQuestionDetailNoAnswerRate');
    const itemQuestionDetailResponses = document.getElementById('itemQuestionDetailResponses');
    const cutScoreComparisons = document.getElementById('cutScoreComparisons');
    const passingScoreDetailsToggle = document.getElementById('passingScoreDetailsToggle');
    const passingScoreDetails = document.getElementById('passingScoreDetails');
    const passingScoreLiveExample = document.getElementById('passingScoreLiveExample');
    const psychometricSampleStatus = document.getElementById('psychometricSampleStatus');
    analyticsFormulaToggle.addEventListener('click', () => {
      const expanded = analyticsFormulaToggle.getAttribute('aria-expanded') === 'true';
      analyticsFormulaToggle.setAttribute('aria-expanded', String(!expanded));
      analyticsFormulaToggle.textContent = expanded ? 'View formulas' : 'Hide formulas';
      analyticsFormulaPanel.hidden = expanded;
    });
    itemAnalysisToggle.addEventListener('click', () => {
      const expanded = itemAnalysisToggle.getAttribute('aria-expanded') === 'true';
      itemAnalysisToggle.setAttribute('aria-expanded', String(!expanded));
      itemAnalysisToggle.textContent = expanded ? 'Show answer-box table' : 'Hide answer-box table';
      itemAnalysisTableSection.hidden = expanded;
    });
    function renderItemRateFilteredItems(items, emptyMessage) {
      itemRateFilteredItemsBody.textContent = '';
      if (items.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 9;
        cell.textContent = emptyMessage;
        row.appendChild(cell);
        itemRateFilteredItemsBody.appendChild(row);
        return;
      }
      items.forEach(({ statistics, itemCode, responseCount, noAnswerCount, correctRate, itemDiscriminationIndex, itemRestCorrelation }) => {
        const row = document.createElement('tr');
        const itemCell = document.createElement('td');
        itemCell.textContent = itemCode;
        row.appendChild(itemCell);

        const questionCell = document.createElement('td');
        const section = document.createElement('strong');
        section.textContent = statistics.section;
        const prompt = document.createElement('div');
        prompt.textContent = statistics.prompt;
        questionCell.append(section, prompt);
        row.appendChild(questionCell);

        [statistics.correct, statistics.incorrect, noAnswerCount, responseCount]
          .forEach(value => {
            const cell = document.createElement('td');
            cell.textContent = String(value);
            row.appendChild(cell);
          });
        const rateCell = document.createElement('td');
        rateCell.textContent = `${correctRate.toFixed(1)}%`;
        row.appendChild(rateCell);
        const discriminationIndexCell = document.createElement('td');
        discriminationIndexCell.textContent = itemDiscriminationIndex === null
          ? '—'
          : itemDiscriminationIndex.toFixed(2);
        discriminationIndexCell.title = itemDiscriminationIndex === null
          ? 'Not interpretable: at least 8 complete attempts and distinct upper/lower score groups are needed.'
          : itemDiscriminationIndex < 0
            ? 'Negative discrimination is a review flag.'
            : itemDiscriminationIndex >= 0.3
              ? 'At or above the common 0.30 screening target.'
              : 'Below the common 0.30 screening target; interpret with other evidence.';
        row.appendChild(discriminationIndexCell);
        const discriminationCell = document.createElement('td');
        discriminationCell.textContent = itemRestCorrelation === null ? '—' : itemRestCorrelation.toFixed(2);
        discriminationCell.title = itemRestCorrelation === null
          ? 'Not interpretable: insufficient complete responses or no score variation.'
          : 'Corrected item-rest correlation; higher positive values indicate stronger discrimination.';
        row.appendChild(discriminationCell);
        itemRateFilteredItemsBody.appendChild(row);
      });
    }

    itemRateFilterButton.addEventListener('click', () => {
      itemRateBandButtons.forEach(input => { input.checked = false; });
      itemRateFilterSummary.textContent = 'Check one or more difficulty bands above to view matching answer boxes.';
      renderItemRateFilteredItems([], 'Choose a difficulty band to list answer boxes.');
      itemRateFilterDialog.showModal();
    });
    itemRateBandButtons.forEach(input => {
      input.addEventListener('change', () => {
        const selectedBands = itemRateBandButtons.filter(bandInput => bandInput.checked);
        if (selectedBands.length === 0) {
          itemRateFilterSummary.textContent = 'Check one or more difficulty bands above to view matching answer boxes.';
          renderItemRateFilteredItems([], 'Choose a difficulty band to list answer boxes.');
          return;
        }
        const matchesSelectedBand = item => selectedBands.some(bandInput => {
          const minimumRate = Number(bandInput.dataset.minRate);
          const maximumRate = Number(bandInput.dataset.maxRate);
          const excludesMinimum = bandInput.dataset.minExclusive === 'true';
          const includesMaximum = bandInput.dataset.maxInclusive === 'true';
          return (excludesMinimum ? item.correctRate > minimumRate : item.correctRate >= minimumRate)
            && (includesMaximum ? item.correctRate <= maximumRate : item.correctRate < maximumRate);
        });
        const matchingItems = itemDifficultyItems.filter(matchesSelectedBand);
        const selectedLabels = selectedBands.map(bandInput => bandInput.nextElementSibling.textContent.trim());
        const rangeLabel = selectedLabels.join(', ');
        itemRateFilterSummary.textContent = matchingItems.length
          ? `${matchingItems.length} ${matchingItems.length === 1 ? 'answer box' : 'answer boxes'} in the selected difficulty band${selectedBands.length > 1 ? 's' : ''}: ${rangeLabel}.`
          : `No answer boxes fall in the selected difficulty band${selectedBands.length > 1 ? 's' : ''}: ${rangeLabel}.`;
        renderItemRateFilteredItems(matchingItems, `No answer boxes fall in the selected difficulty band${selectedBands.length > 1 ? 's' : ''}: ${rangeLabel}.`);
      });
    });
    closeItemRateFilterDialog.addEventListener('click', () => itemRateFilterDialog.close());
    itemRateFilterDialog.addEventListener('click', event => {
      if (event.target === itemRateFilterDialog) itemRateFilterDialog.close();
    });
    passingScoreDetailsToggle.addEventListener('click', () => {
      const expanded = passingScoreDetailsToggle.getAttribute('aria-expanded') === 'true';
      passingScoreDetailsToggle.setAttribute('aria-expanded', String(!expanded));
      passingScoreDetailsToggle.textContent = expanded ? 'View calculation' : 'Hide calculation';
      passingScoreDetails.hidden = expanded;
    });
    itemCorrectCountFilter.addEventListener('input', updateAnalytics);
    clearItemCorrectCountFilter.addEventListener('click', () => {
      itemCorrectCountFilter.value = '';
      updateAnalytics();
      itemCorrectCountFilter.focus();
    });
    itemIncorrectCountFilter.addEventListener('input', updateAnalytics);
    clearItemIncorrectCountFilter.addEventListener('click', () => {
      itemIncorrectCountFilter.value = '';
      updateAnalytics();
      itemIncorrectCountFilter.focus();
    });
    const warningSettingsReference = doc(adminDb, WARNING_SETTINGS_COLLECTION, WARNING_SETTINGS_DOCUMENT);
    if (leaveWarningToggle && warningSettingStatus) {
      leaveWarningToggle.addEventListener('click', async () => {
        const currentlyEnabled = leaveWarningToggle.getAttribute('aria-pressed') === 'true';
        leaveWarningToggle.disabled = true;
        warningSettingStatus.textContent = 'Saving test warning setting...';
        warningSettingStatus.hidden = false;
        try {
          await setDoc(warningSettingsReference, { [LEAVE_WARNING_FIELD]: !currentlyEnabled }, { merge: true });
        } catch (error) {
          console.error('Unable to update the assessment warning setting:', error);
          warningSettingStatus.textContent = 'Could not save this setting. Check Firestore rules and try again.';
          warningSettingStatus.hidden = false;
          leaveWarningToggle.disabled = false;
        }
      });

      onSnapshot(warningSettingsReference, snapshot => {
        const enabled = !snapshot.exists() || snapshot.data()[LEAVE_WARNING_FIELD] !== false;
        leaveWarningToggle.textContent = `Leave-assessment warning: ${enabled ? 'ON' : 'OFF'}`;
        leaveWarningToggle.setAttribute('aria-pressed', String(enabled));
        leaveWarningToggle.disabled = false;
        warningSettingStatus.textContent = '';
        warningSettingStatus.hidden = true;
      }, error => {
        console.error('Unable to load the assessment warning setting:', error);
        leaveWarningToggle.disabled = true;
        warningSettingStatus.textContent = 'Could not load the setting. Check Firestore rules and refresh.';
        warningSettingStatus.hidden = false;
      });
    }
    if (copyPasteToggle && copyPasteSettingStatus) {
      copyPasteToggle.addEventListener('click', async () => {
        const currentlyEnabled = copyPasteToggle.getAttribute('aria-pressed') === 'true';
        copyPasteToggle.disabled = true;
        copyPasteSettingStatus.textContent = 'Saving copy/paste restriction setting...';
        copyPasteSettingStatus.hidden = false;
        try {
          await setDoc(warningSettingsReference, { [COPY_PASTE_RESTRICTION_FIELD]: !currentlyEnabled }, { merge: true });
        } catch (error) {
          console.error('Unable to update the copy/paste restriction setting:', error);
          copyPasteSettingStatus.textContent = 'Could not save this setting. Check Firestore rules and try again.';
          copyPasteSettingStatus.hidden = false;
          copyPasteToggle.disabled = false;
        }
      });

      onSnapshot(warningSettingsReference, snapshot => {
        const enabled = !snapshot.exists() || snapshot.data()[COPY_PASTE_RESTRICTION_FIELD] !== false;
        copyPasteToggle.textContent = `Copy/paste blocked: ${enabled ? 'ON' : 'OFF'}`;
        copyPasteToggle.setAttribute('aria-pressed', String(enabled));
        copyPasteToggle.disabled = false;
        copyPasteSettingStatus.textContent = '';
        copyPasteSettingStatus.hidden = true;
      }, error => {
        console.error('Unable to load the copy/paste restriction setting:', error);
        copyPasteToggle.disabled = true;
        copyPasteSettingStatus.textContent = 'Could not load the setting. Check Firestore rules and refresh.';
        copyPasteSettingStatus.hidden = false;
      });
    }

    async function regradeSavedAnswers(documents) {
      const entries = documents.map(document => ({ id: document.id, data: document.data() }));
      if (regradingSavedAnswers) return entries;
      const corrections = entries
        .map(entry => ({ ...entry, correction: getSavedAnswerCorrections(entry.data) }))
        .filter(entry => entry.correction);
      if (corrections.length === 0) return entries;

      regradingSavedAnswers = true;
      try {
        for (let start = 0; start < corrections.length; start += 450) {
          const batch = writeBatch(adminDb);
          corrections.slice(start, start + 450).forEach(({ id, correction }) => {
            batch.update(doc(adminDb, 'pdmResults', id), correction);
          });
          await batch.commit();
        }
        regradeFailed = false;
        const correctionsById = new Map(corrections.map(({ id, correction }) => [id, correction]));
        return entries.map(entry => {
          const correction = correctionsById.get(entry.id);
          return correction ? { ...entry, data: { ...entry.data, ...correction } } : entry;
        });
      } catch (error) {
        regradeFailed = true;
        console.error('Unable to regrade saved PDM answers:', error);
        showMessage(message, 'Could not regrade saved results. Publish the updated Firestore rules, then refresh the results dashboard.');
        return entries;
      } finally {
        regradingSavedAnswers = false;
      }
    }

    function updateAnalytics() {
      const scores = results
        .map(result => Number(result.score))
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      const sampleSize = scores.length;
      const formatScore = score => Number(score.toFixed(2)).toString();
      const formatCalculation = value => Number(value.toFixed(8)).toString();
      const scoreTotal = scores.reduce((sum, score) => sum + score, 0);
      const sumSquaredScores = scores.reduce((sum, score) => sum + score * score, 0);
      const meanScore = sampleSize ? scoreTotal / sampleSize : 0;
      const medianScore = sampleSize
        ? sampleSize % 2
          ? scores[Math.floor(sampleSize / 2)]
          : (scores[sampleSize / 2 - 1] + scores[sampleSize / 2]) / 2
        : null;
      analyticsSampleSize.textContent = `${results.length} ${results.length === 1 ? 'attempt' : 'attempts'}`;

      document.getElementById('scoreMean').textContent = sampleSize
        ? `${formatScore(meanScore)} / ${TOTAL_POINTS}`
        : '—';
      document.getElementById('scoreMedian').textContent = sampleSize
        ? formatScore(medianScore)
        : '—';

      const scoreFrequencies = new Map();
      scores.forEach(score => scoreFrequencies.set(score, (scoreFrequencies.get(score) || 0) + 1));
      const highestFrequency = Math.max(0, ...scoreFrequencies.values());
      const modes = [...scoreFrequencies.entries()]
        .filter(([, frequency]) => frequency === highestFrequency)
        .map(([score]) => formatScore(score));
      const modeDetails = [...scoreFrequencies.entries()]
        .filter(([, frequency]) => frequency === highestFrequency && frequency > 1)
        .map(([score, frequency]) => `${formatScore(score)} occurs ${frequency} times`);
      document.getElementById('scoreMode').textContent = !sampleSize
        ? '—'
        : highestFrequency < 2
          ? 'No mode'
          : modes.join(', ');
      const squaredDeviationTotal = scores.reduce((sum, score) => {
        const difference = score - meanScore;
        return sum + difference * difference;
      }, 0);
      const populationVariance = sampleSize > 0
        ? squaredDeviationTotal / sampleSize
        : null;
      const populationStandardDeviation = populationVariance === null ? null : Math.sqrt(populationVariance);
      const shortcutVariance = sampleSize > 0
        ? Math.max(0, (sampleSize * sumSquaredScores - scoreTotal * scoreTotal) / (sampleSize * sampleSize))
        : null;
      const shortcutStandardDeviation = shortcutVariance === null ? null : Math.sqrt(shortcutVariance);
      const standardDeviationRatio = populationStandardDeviation === null
        ? null
        : populationStandardDeviation / TOTAL_POINTS;
      const standardDeviationCategory = standardDeviationRatio === null
        ? null
        : standardDeviationRatio < 0.1
          ? 'Low spread'
          : standardDeviationRatio <= 0.2
            ? 'Moderate spread'
            : 'High spread';
      const standardDeviationText = populationStandardDeviation === null
        ? '—'
        : formatScore(populationStandardDeviation);
      document.getElementById('scoreStandardDeviation').textContent = standardDeviationText;
      standardDeviationLevel.textContent = standardDeviationCategory === null
        ? 'No scored attempts yet'
        : `${standardDeviationCategory} (${(standardDeviationRatio * 100).toFixed(1)}% of scale)`;
      standardDeviationMeaning.textContent = sampleSize
        ? `For these ${sampleSize} scored attempts, the mean is ${formatScore(meanScore)} points and the population SD is ${formatScore(populationStandardDeviation)} points, or ${(standardDeviationRatio * 100).toFixed(1)}% of the 36-point scale.`
        : 'No score data available yet.';
      document.getElementById('meanFormulaExample').textContent = sampleSize
        ? `Add all ${sampleSize} scores: Σxᵢ = ${formatCalculation(scoreTotal)}.\nMean: μ = Σxᵢ ÷ N = ${formatCalculation(scoreTotal)} ÷ ${sampleSize} = ${formatCalculation(meanScore)} ≈ ${formatScore(meanScore)}.`
        : 'No scores available yet.';
      document.getElementById('medianFormulaExample').textContent = !sampleSize
        ? 'No scores available yet.'
        : sampleSize % 2
          ? `N = ${sampleSize} (odd): the center is sorted position ${(sampleSize + 1) / 2}.\nMedian = ${formatScore(medianScore)}.`
          : `N = ${sampleSize} (even): the center positions are ${sampleSize / 2} and ${sampleSize / 2 + 1}.\nMedian = (${formatScore(scores[sampleSize / 2 - 1])} + ${formatScore(scores[sampleSize / 2])}) ÷ 2 = ${formatCalculation(medianScore)}.`;
      document.getElementById('modeFormulaExample').textContent = !sampleSize
        ? 'No scores available yet.'
        : highestFrequency < 2
          ? 'No repeated score; there is no mode.'
          : `Frequency check: ${modeDetails.join('; ')}.\nMode = ${modes.join(', ')}.`;
      const firstSquaredDeviation = sampleSize
        ? (scores[0] - meanScore) ** 2
        : null;
      document.getElementById('standardDeviationFormulaExample').textContent = populationStandardDeviation === null
        ? 'No scores available yet.'
        : `N = ${sampleSize}; mean μ = ${formatCalculation(meanScore)}.\nExample term: for x₁ = ${formatScore(scores[0])}, (x₁ − μ)² = (${formatScore(scores[0])} − ${formatCalculation(meanScore)})² = ${formatCalculation(firstSquaredDeviation)}.\nAdd all ${sampleSize} squared differences: Σ(xᵢ − μ)² = ${formatCalculation(squaredDeviationTotal)}.\nσ = √[${formatCalculation(squaredDeviationTotal)} ÷ ${sampleSize}] = √${formatCalculation(populationVariance)} = ${formatCalculation(populationStandardDeviation)} ≈ ${formatScore(populationStandardDeviation)}.`;
      document.getElementById('standardDeviationShortcutExample').textContent = populationStandardDeviation === null
        ? ''
        : `\nFrequency form (fᵢ = count of each unique score): ${scoreFrequencies.size} score values; Σfᵢxᵢ = ${formatCalculation(scoreTotal)} and Σfᵢxᵢ² = ${formatCalculation(sumSquaredScores)}.\nσ = √[(NΣfᵢxᵢ² − (Σfᵢxᵢ)²) ÷ N²]\n= √[(${sampleSize} × ${formatCalculation(sumSquaredScores)} − ${formatCalculation(scoreTotal)}²) ÷ ${sampleSize}²]\n= √[${formatCalculation(sampleSize * sumSquaredScores - scoreTotal * scoreTotal)} ÷ ${formatCalculation(sampleSize * sampleSize)}]\n= √${formatCalculation(shortcutVariance)} = ${formatCalculation(shortcutStandardDeviation)} ≈ ${formatScore(shortcutStandardDeviation)}.`;

      const scoreBands = Array(TOTAL_POINTS + 1).fill(0);
      scores.forEach(score => {
        const band = Math.max(0, Math.min(TOTAL_POINTS, Math.floor(score)));
        scoreBands[band] += 1;
      });
      const maximumBandCount = Math.max(1, ...scoreBands);
      scoreDistributionChart.textContent = '';
      scoreDistributionDetail.hidden = true;
      scoreDistributionDetailBody.textContent = '';
      scoreDistributionChart.hidden = sampleSize === 0;
      scoreDistributionAxisLabel.hidden = sampleSize === 0;
      scoreDistributionEmpty.hidden = sampleSize > 0;
      scoreDistributionChart.setAttribute(
        'aria-label',
        `Score distribution for ${sampleSize} attempts; scores range from 0 to ${TOTAL_POINTS} points. Select a score band to view matching attempts.`
      );
      scoreBands.forEach((frequency, score) => {
        const bandLabel = score === TOTAL_POINTS
          ? `${score} points`
          : `${score} to less than ${score + 1} points`;
        const column = document.createElement('button');
        column.type = 'button';
        column.className = 'score-distribution-column';
        column.title = `${bandLabel}: ${frequency} ${frequency === 1 ? 'attempt' : 'attempts'}`;
        column.setAttribute('aria-label', `${column.title}. Select to show matching attempts.`);
        column.setAttribute('aria-pressed', 'false');
        column.addEventListener('click', () => {
          scoreDistributionChart.querySelectorAll('.score-distribution-column').forEach(button => {
            button.classList.remove('is-selected');
            button.setAttribute('aria-pressed', 'false');
          });
          column.classList.add('is-selected');
          column.setAttribute('aria-pressed', 'true');
          const matchingResults = results.filter(result => {
            const resultScore = Number(result.score);
            return Number.isFinite(resultScore)
              && Math.max(0, Math.min(TOTAL_POINTS, Math.floor(resultScore))) === score;
          });
          scoreDistributionDetailTitle.textContent = score === TOTAL_POINTS
            ? `Attempts scoring ${TOTAL_POINTS} points`
            : `Attempts scoring ${score} to less than ${score + 1} points`;
          scoreDistributionDetailSummary.textContent = `${matchingResults.length} ${matchingResults.length === 1 ? 'attempt' : 'attempts'} in this band, out of ${sampleSize} saved attempts.`;
          scoreDistributionDetailBody.textContent = '';
          if (matchingResults.length === 0) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 5;
            cell.textContent = 'No attempts in this score band.';
            row.appendChild(cell);
            scoreDistributionDetailBody.appendChild(row);
          }
          matchingResults.forEach(result => {
            const row = document.createElement('tr');
            const candidateCell = document.createElement('td');
            const candidateName = document.createElement('strong');
            candidateName.textContent = result.name || 'Unknown candidate';
            candidateCell.appendChild(candidateName);
            const candidateMeta = [result.email, result.location].filter(Boolean).join(' · ');
            if (candidateMeta) {
              const candidateDetails = document.createElement('small');
              candidateDetails.textContent = candidateMeta;
              candidateCell.appendChild(candidateDetails);
            }
            row.appendChild(candidateCell);

            const exactScoreCell = document.createElement('td');
            exactScoreCell.textContent = `${formatScore(Number(result.score))} / ${TOTAL_POINTS}`;
            row.appendChild(exactScoreCell);

            const finishedCell = document.createElement('td');
            finishedCell.textContent = Number(result.submittedAt) > 0
              ? `${formatDate(result.submittedAt)} ${formatTime(result.submittedAt)}`
              : 'Not recorded';
            row.appendChild(finishedCell);

            const outcomeCell = document.createElement('td');
            const outcome = document.createElement('span');
            outcome.className = `status ${result.passed ? 'status-passed' : 'status-failed'}`;
            outcome.textContent = result.passed ? 'Passed' : 'Not passed';
            outcomeCell.appendChild(outcome);
            row.appendChild(outcomeCell);

            const reportCell = document.createElement('td');
            const reportButton = document.createElement('button');
            reportButton.type = 'button';
            reportButton.className = 'button button-secondary button-small';
            reportButton.textContent = 'View report';
            reportButton.addEventListener('click', () => {
              try {
                openResultReport(result);
              } catch (error) {
                console.error('Unable to open PDM assessment result report:', error);
                showMessage(message, 'Unable to open the result report. Close any open report and try again.');
              }
            });
            reportCell.appendChild(reportButton);
            row.appendChild(reportCell);
            scoreDistributionDetailBody.appendChild(row);
          });
          scoreDistributionDetail.hidden = false;
        });
        const count = document.createElement('span');
        count.className = 'score-distribution-count';
        count.textContent = String(frequency);
        const track = document.createElement('span');
        track.className = 'score-distribution-track';
        const bar = document.createElement('span');
        bar.className = 'score-distribution-bar';
        bar.style.height = `${frequency / maximumBandCount * 100}%`;
        track.appendChild(bar);
        const label = document.createElement('span');
        label.className = 'score-distribution-label';
        label.textContent = String(score);
        column.append(count, track, label);
        scoreDistributionChart.appendChild(column);
      });

      const itemStatistics = new Map();
      const itemResponsePatterns = [];
      results.forEach(result => {
        const processedItems = new Set();
        const responsePattern = new Map();
        result.sections.forEach((section, sectionIndex) => {
          if (!section || !Array.isArray(section.questions)) return;
          section.questions.forEach((item, index) => {
            if (!item || typeof item.correct !== 'boolean') return;
            const mappedAnswerId = legacyAnswerIdsBySection[sectionIndex]?.[index];
            const answerId = scoredAnswerIds.has(item.answerId)
              ? item.answerId
              : mappedAnswerId;
            if (!answerId || !scoredAnswerIds.has(answerId)) return;
            const prompt = String(item.prompt || item.answerId || `Scored response ${index + 1}`);
            const itemPrompt = prompt;
            const key = `answer:${answerId}`;
            if (processedItems.has(key)) return;
            processedItems.add(key);
            const hasAnswer = typeof item.answer !== 'string' || item.answer.trim() !== '';
            let statistics = itemStatistics.get(key);
            if (!statistics) {
              statistics = {
                answerId,
                section: section.number ? `Section ${section.number}` : 'Assessment',
                prompt: itemPrompt,
                correct: 0,
                incorrect: 0
              };
              itemStatistics.set(key, statistics);
            }
            if (hasAnswer) {
              responsePattern.set(answerId, item.correct);
              if (item.correct) statistics.correct += 1;
              else statistics.incorrect += 1;
            }
          });
        });
        itemResponsePatterns.push(responsePattern);
      });

      const reliabilityAnalysis = analyzeItemResponseConsistency(itemResponsePatterns);
      itemReliabilityAlpha.textContent = reliabilityAnalysis.alpha === null
        ? '—'
        : reliabilityAnalysis.alpha.toFixed(2);
      itemReliabilitySample.textContent = `${reliabilityAnalysis.completeAttemptCount} complete attempt${reliabilityAnalysis.completeAttemptCount === 1 ? '' : 's'} with all ${scoredAnswerIds.size} scored answer boxes answered; incomplete or timed-out attempts are excluded.`;
      if (reliabilityAnalysis.alpha === null) {
        itemReliabilityInterpretation.textContent = reliabilityAnalysis.completeAttemptCount < 2
          ? 'At least two complete answer records are needed, with variation in total scores, to estimate internal consistency.'
          : 'The complete attempts have no variation in total scores, so internal consistency cannot be estimated.';
      } else {
        const alpha = reliabilityAnalysis.alpha;
        const reliabilityLabel = alpha < 0.6
          ? 'Low internal consistency; review scoring, content alignment, and whether the test measures one coherent construct.'
          : alpha < 0.7
            ? 'Questionable internal consistency; review items and use this only as a preliminary signal.'
            : alpha < 0.8
              ? 'A commonly used preliminary group-level range; this alone is not enough for high-stakes individual decisions.'
              : alpha < 0.9
                ? 'Good internal consistency by common rules of thumb; this does not establish validity.'
                : 'Very high internal consistency; check for redundant items and remember this does not establish validity.';
        itemReliabilityInterpretation.textContent = `${reliabilityAnalysis.completeAttemptCount < 30 ? 'Fewer than 30 complete attempts: treat this estimate as very preliminary. ' : ''}${reliabilityLabel} Thresholds are context-dependent heuristics, not pass/fail standards.`;
      }

      const allItems = [...itemStatistics.values()].map((statistics, index) => ({
        statistics,
        itemCode: `Q${String(index + 1).padStart(2, '0')}`,
        itemDiscriminationIndex: reliabilityAnalysis.itemDiscriminationIndices.get(statistics.answerId) ?? null,
        itemRestCorrelation: reliabilityAnalysis.itemRestCorrelations.get(statistics.answerId) ?? null
      }));
      itemDifficultyItems = allItems.reduce((itemsWithRates, item) => {
        const { statistics, itemCode, itemDiscriminationIndex, itemRestCorrelation } = item;
        const responseCount = statistics.correct + statistics.incorrect;
        const noAnswerCount = Math.max(0, results.length - responseCount);
        if (responseCount === 0) return itemsWithRates;
        const correctRate = statistics.correct / responseCount * 100;
        itemsWithRates.push({
          statistics,
          itemCode,
          responseCount,
          noAnswerCount,
          correctRate,
          itemDiscriminationIndex,
          itemRestCorrelation
        });
        return itemsWithRates;
      }, []).sort((first, second) => (
        first.correctRate - second.correctRate
        || second.statistics.incorrect - first.statistics.incorrect
      ));
      itemRateFilterButton.disabled = itemStatistics.size === 0;
      const correctFilterText = itemCorrectCountFilter.value.trim();
      const incorrectFilterText = itemIncorrectCountFilter.value.trim();
      const parseCountRanges = filterText => filterText === ''
        ? []
        : filterText.split(',').map(part => {
          const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
          if (!match) return null;
          const minimum = Number(match[1]);
          const maximum = Number(match[2] || match[1]);
          return Number.isSafeInteger(minimum) && Number.isSafeInteger(maximum) && maximum >= minimum
            ? [minimum, maximum]
            : null;
        });
      const correctCountRanges = parseCountRanges(correctFilterText);
      const incorrectCountRanges = parseCountRanges(incorrectFilterText);
      const isValidCountFilter = (filterText, ranges) => (
        filterText === '' || (ranges.length > 0 && ranges.every(Boolean))
      );
      const validFilter = isValidCountFilter(correctFilterText, correctCountRanges)
        && isValidCountFilter(incorrectFilterText, incorrectCountRanges);
      const matchesCountFilter = (count, filterText, ranges) => filterText === ''
        || ranges.some(([minimum, maximum]) => count >= minimum && count <= maximum);
      const hasCountFilter = correctFilterText !== '' || incorrectFilterText !== '';
      const visibleItems = validFilter
        ? allItems.filter(({ statistics }) => (
          matchesCountFilter(statistics.correct, correctFilterText, correctCountRanges)
          && matchesCountFilter(statistics.incorrect, incorrectFilterText, incorrectCountRanges)
        ))
        : [];
      itemCorrectCountFilter.disabled = itemStatistics.size === 0;
      clearItemCorrectCountFilter.disabled = correctFilterText === '';
      itemIncorrectCountFilter.disabled = itemStatistics.size === 0;
      clearItemIncorrectCountFilter.disabled = incorrectFilterText === '';
      itemAnalysisFilterStatus.textContent = itemStatistics.size === 0
        ? 'Answer-box filtering is unavailable because item-level responses have not been recorded.'
        : !validFilter
          ? 'Use nonnegative whole numbers separated by commas, or ranges such as 1-10.'
          : !hasCountFilter
            ? `Showing all ${allItems.length} scored answer boxes.`
            : `Showing ${visibleItems.length} of ${allItems.length} scored answer boxes for the selected correct and incorrect counts.`;
      itemAnalysisFilterEmpty.textContent = validFilter && hasCountFilter
        ? 'No answer boxes match these correct and incorrect count filters.'
        : 'Use nonnegative whole numbers separated by commas, or ranges such as 1-10.';
      itemAnalysisFilterEmpty.hidden = visibleItems.length > 0
        || itemStatistics.size === 0
        || !validFilter
        || !hasCountFilter;

      itemAnalysisBody.textContent = '';
      itemAnalysisEmpty.hidden = itemStatistics.size > 0;
      itemAnalysisTableWrap.hidden = visibleItems.length === 0;
      itemCorrectChartWrap.hidden = visibleItems.length === 0;
      itemCorrectChart.textContent = '';
      itemQuestionDetail.hidden = true;
      let selectedItemButton = null;
      const maximumItemResponses = Math.max(1, results.length);
      itemCorrectChartScale.textContent = `(0–${maximumItemResponses} attempts per bar)`;
      visibleItems.forEach(({ statistics, itemCode, itemDiscriminationIndex, itemRestCorrelation }) => {
        const responseCount = statistics.correct + statistics.incorrect;
        const noAnswerCount = Math.max(0, results.length - responseCount);
        const correctRate = responseCount ? statistics.correct / responseCount * 100 : 0;
        const incorrectRate = responseCount ? statistics.incorrect / responseCount * 100 : 0;
        const difficultyIndex = correctRate;
        const noAnswerRate = results.length ? noAnswerCount / results.length * 100 : 0;
        const chartRow = document.createElement('button');
        chartRow.type = 'button';
        chartRow.className = 'item-correct-chart-row';
        chartRow.setAttribute('role', 'listitem');
        chartRow.setAttribute('aria-pressed', 'false');
        chartRow.setAttribute('aria-controls', 'itemQuestionDetail');
        chartRow.tabIndex = 0;
        chartRow.title = `${itemCode} · ${statistics.section}: ${statistics.prompt}. ${statistics.correct} correct, ${statistics.incorrect} incorrect, ${noAnswerCount} no answer from ${results.length} attempts.`;
        chartRow.setAttribute('aria-label', chartRow.title);
        chartRow.addEventListener('click', () => {
          if (selectedItemButton) {
            selectedItemButton.classList.remove('is-selected');
            selectedItemButton.setAttribute('aria-pressed', 'false');
          }
          selectedItemButton = chartRow;
          chartRow.classList.add('is-selected');
          chartRow.setAttribute('aria-pressed', 'true');
          itemQuestionDetailSection.textContent = statistics.section;
          itemQuestionDetailTitle.textContent = itemCode;
          itemQuestionDetailPrompt.textContent = statistics.prompt;
          itemQuestionDetailCorrect.textContent = String(statistics.correct);
          itemQuestionDetailIncorrect.textContent = String(statistics.incorrect);
          itemQuestionDetailCorrectRate.textContent = `${correctRate.toFixed(1)}% of answered attempts`;
          itemQuestionDetailIncorrectRate.textContent = `${incorrectRate.toFixed(1)}% of answered attempts`;
          itemQuestionDetailNoAnswer.textContent = String(noAnswerCount);
          itemQuestionDetailNoAnswerRate.textContent = `${noAnswerRate.toFixed(1)}% of all attempts`;
          itemQuestionDetailResponses.textContent = String(responseCount);
          itemQuestionDetail.hidden = false;
        });
        const chartCount = document.createElement('span');
        chartCount.className = 'item-correct-chart-count';
        chartCount.textContent = `${statistics.correct}/${statistics.incorrect}/${noAnswerCount}`;
        const chartTrack = document.createElement('span');
        chartTrack.className = 'item-correct-chart-track';
        const noAnswerChartBar = document.createElement('span');
        noAnswerChartBar.className = 'item-correct-chart-bar item-correct-chart-bar-no-answer';
        noAnswerChartBar.style.flexBasis = `${noAnswerCount / maximumItemResponses * 100}%`;
        const incorrectChartBar = document.createElement('span');
        incorrectChartBar.className = 'item-correct-chart-bar item-correct-chart-bar-incorrect';
        incorrectChartBar.style.flexBasis = `${statistics.incorrect / maximumItemResponses * 100}%`;
        const chartBar = document.createElement('span');
        chartBar.className = 'item-correct-chart-bar';
        chartBar.style.flexBasis = `${statistics.correct / maximumItemResponses * 100}%`;
        chartTrack.append(noAnswerChartBar, incorrectChartBar, chartBar);
        const chartLabel = document.createElement('span');
        chartLabel.className = 'item-correct-chart-label';
        chartLabel.textContent = itemCode;
        chartRow.append(chartCount, chartTrack, chartLabel);
        itemCorrectChart.appendChild(chartRow);

        const row = document.createElement('tr');
        const itemCell = document.createElement('td');
        const itemIndex = document.createElement('span');
        itemIndex.className = 'item-analysis-number';
        itemIndex.textContent = itemCode;
        const sectionName = document.createElement('span');
        sectionName.className = 'item-analysis-section';
        sectionName.textContent = statistics.section;
        const prompt = document.createElement('span');
        prompt.className = 'item-analysis-prompt';
        prompt.textContent = statistics.prompt;
        itemCell.append(itemIndex, sectionName, prompt);
        row.appendChild(itemCell);
        [responseCount, statistics.correct, statistics.incorrect, noAnswerCount].forEach(value => {
          const cell = document.createElement('td');
          cell.textContent = String(value);
          row.appendChild(cell);
        });
        const rateCell = document.createElement('td');
        const rateText = document.createElement('span');
        rateText.className = 'item-analysis-rate';
        rateText.textContent = `${difficultyIndex.toFixed(1)}%`;
        const responseBar = document.createElement('span');
        responseBar.className = 'item-analysis-bar';
        responseBar.setAttribute(
          'role',
          'img'
        );
        responseBar.setAttribute('aria-label', `${statistics.correct} correct, ${statistics.incorrect} incorrect, ${noAnswerCount} no answer`);
        const correctBar = document.createElement('span');
        correctBar.className = 'item-analysis-bar-correct';
        correctBar.style.width = `${difficultyIndex}%`;
        const incorrectBar = document.createElement('span');
        incorrectBar.className = 'item-analysis-bar-incorrect';
        incorrectBar.style.width = `${responseCount ? statistics.incorrect / responseCount * 100 : 0}%`;
        responseBar.append(correctBar, incorrectBar);
        rateCell.append(rateText, responseBar);
        row.appendChild(rateCell);
        const discriminationIndexCell = document.createElement('td');
        discriminationIndexCell.textContent = itemDiscriminationIndex === null
          ? '—'
          : itemDiscriminationIndex.toFixed(2);
        discriminationIndexCell.title = itemDiscriminationIndex === null
          ? 'Not interpretable: at least 8 complete attempts and distinct upper/lower score groups are needed.'
          : itemDiscriminationIndex < 0
            ? 'Negative discrimination is a review flag.'
            : itemDiscriminationIndex >= 0.3
              ? 'At or above the common 0.30 screening target.'
              : 'Below the common 0.30 screening target; interpret with other evidence.';
        row.appendChild(discriminationIndexCell);
        const discriminationCell = document.createElement('td');
        discriminationCell.textContent = itemRestCorrelation === null ? '—' : itemRestCorrelation.toFixed(2);
        discriminationCell.title = itemRestCorrelation === null
          ? 'Not interpretable: insufficient complete responses or no score variation.'
          : itemRestCorrelation < 0
            ? 'Negative item-rest correlation is a review flag; check the key, scoring, and item alignment.'
            : itemRestCorrelation < 0.2
              ? 'Weak discrimination by a common rule of thumb; review with content evidence.'
              : itemRestCorrelation < 0.3
                ? 'Borderline discrimination by a common rule of thumb; review with other evidence.'
                : 'Generally useful discrimination by a common rule of thumb; not proof of validity.';
        row.appendChild(discriminationCell);
        itemAnalysisBody.appendChild(row);
      });

      const cutScores = [26, 28, 30, PASSING_SCORE, 32, 34];
      cutScoreComparisons.textContent = '';
      cutScores.forEach(cutScore => {
        const passed = scores.filter(score => score >= cutScore).length;
        const passRate = sampleSize ? passed / sampleSize * 100 : 0;
        const isRecommended = cutScore === 26;
        const isCurrent = cutScore === PASSING_SCORE;
        const row = document.createElement('div');
        row.className = `cut-score-row${isRecommended ? ' is-recommended' : ''}${isCurrent ? ' is-current' : ''}`;
        const label = document.createElement('span');
        label.className = 'cut-score-label';
        label.textContent = `${cutScore}/${TOTAL_POINTS}${isRecommended ? ' · Suggested' : isCurrent ? ' · Current' : ''}`;
        const track = document.createElement('span');
        track.className = 'cut-score-track';
        const bar = document.createElement('span');
        bar.className = 'cut-score-bar';
        bar.style.width = `${passRate}%`;
        track.appendChild(bar);
        const value = document.createElement('span');
        value.className = 'cut-score-value';
        value.textContent = `${passed} of ${sampleSize} (${Math.round(passRate)}%)`;
        row.append(label, track, value);
        cutScoreComparisons.appendChild(row);
      });

      const recommendedPassCount = scores.filter(score => score >= 26).length;
      const currentPassCount = scores.filter(score => score >= PASSING_SCORE).length;
      const strictPassCount = scores.filter(score => score >= 34).length;
      passingScoreLiveExample.textContent = sampleSize
        ? `Among ${sampleSize} current saved attempts, ${recommendedPassCount} (${(recommendedPassCount / sampleSize * 100).toFixed(1)}%) score at least 26/36; ${currentPassCount} (${(currentPassCount / sampleSize * 100).toFixed(1)}%) score at least ${PASSING_SCORE}/36. These live counts can differ from the 31-attempt historical snapshot above.`
        : 'No current saved attempts are available to compare yet.';

      psychometricSampleStatus.textContent = !sampleSize
        ? 'No scored attempts yet. The score-based threshold comparison will appear when results are available.'
        : `Current taker data (n=${sampleSize}): at 26/36, ${recommendedPassCount} (${(recommendedPassCount / sampleSize * 100).toFixed(1)}%) meet the working threshold; at the current 31/36 cutoff, ${currentPassCount} (${(currentPassCount / sampleSize * 100).toFixed(1)}%) meet it; at 34/36, ${strictPassCount} (${(strictPassCount / sampleSize * 100).toFixed(1)}%) meet the stricter comparison. Recommended score-only pilot threshold: 26/36.`;
    }

    function updateSummary() {
      const passedCount = results.filter(result => result.passed).length;
      const failedCount = results.length - passedCount;
      const averageScore = results.length
        ? results.reduce((total, result) => total + result.score, 0) / results.length
        : 0;
      const passedRate = results.length ? Math.round(passedCount / results.length * 100) : 0;
      const failedRate = results.length ? 100 - passedRate : 0;
      document.getElementById('totalAttempts').textContent = String(results.length);
      document.getElementById('passedCount').textContent = String(passedCount);
      document.getElementById('passedRate').textContent = `${passedRate}%`;
      document.getElementById('averageScore').textContent = `${averageScore.toFixed(2)} / ${TOTAL_POINTS}`;
      document.getElementById('failedCount').textContent = String(failedCount);
      document.getElementById('failedRate').textContent = `${failedRate}%`;
      const outcomeChart = document.getElementById('outcomeChart');
      outcomeChart.style.setProperty('--passed-angle', `${passedRate * 3.6}deg`);
      outcomeChart.classList.toggle('is-empty', results.length === 0);
      outcomeChart.setAttribute('aria-label', `Passed ${passedCount} (${passedRate}%), failed ${failedCount} (${failedRate}%)`);
      document.getElementById('outcomeChartTotal').textContent = String(results.length);
      document.getElementById('chartPassed').textContent = `${passedCount} (${passedRate}%)`;
      document.getElementById('chartFailed').textContent = `${failedCount} (${failedRate}%)`;
      emptyState.hidden = results.length > 0;
      exportButton.disabled = results.length === 0;
      updateAnalytics();
    }

    const exportAnswerIds = legacyAnswerIdsBySection.reduce(
      (answerIds, section) => answerIds.concat(section.filter(answerId => scoredAnswerIds.has(answerId))),
      []
    );

    function getResultAnswerMarks(result) {
      const answerMarks = new Map();
      if (!Array.isArray(result.sections)) return answerMarks;
      result.sections.forEach((section, sectionIndex) => {
        if (!section || !Array.isArray(section.questions)) return;
        section.questions.forEach((item, index) => {
          if (!item || typeof item.correct !== 'boolean') return;
          const mappedAnswerId = legacyAnswerIdsBySection[sectionIndex]?.[index];
          const answerId = scoredAnswerIds.has(item.answerId)
            ? item.answerId
            : mappedAnswerId;
          if (!answerId || !scoredAnswerIds.has(answerId) || answerMarks.has(answerId)) return;
          const hasAnswer = typeof item.answer !== 'string' || item.answer.trim() !== '';
          answerMarks.set(answerId, item.correct ? '✓' : hasAnswer ? '✗' : '');
        });
      });
      return answerMarks;
    }

    function exportFilteredResults() {
      if (visibleResults.length === 0) return;
      const rows = [
        [
          '#', 'Candidate', 'Email', 'Location', 'Date finished', 'Time finished',
          'Time spent (35 min limit)', 'Score', 'Percentage (%)', 'Result',
          ...exportAnswerIds.map((answerId, index) => `Q${String(index + 1).padStart(2, '0')}`)
        ],
        ...filteredResultsForExport.map((result, index) => {
          const answerMarks = getResultAnswerMarks(result);
          return [
            index + 1,
            result.name,
            result.email || 'Not recorded',
            result.location || 'Not recorded',
            toExcelDateCell(result.submittedAt, 1),
            toExcelTimeCell(result.submittedAt, 2),
            formatDuration(result.durationMs),
            Number(result.score),
            Number(result.percentage),
            result.passed ? 'Passed' : 'Not passed',
            ...exportAnswerIds.map(answerId => answerMarks.get(answerId) || '')
          ];
        }),
        [],
        ['Legend', '✓ Correct', '✗ Incorrect', 'Blank = no answer recorded']
      ];
      const fileUrl = URL.createObjectURL(createXlsxBlob(rows));
      const link = document.createElement('a');
      link.href = fileUrl;
      link.download = `pdm-assessment-answer-checklist-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    }

    function renderResults(resetSelection = true) {
      const candidateQuery = candidateFilter.value.trim().toLowerCase();
      const resultQuery = resultFilter.value;
      const dateQuery = dateFilter.value;
      const locationQuery = locationFilter.value.toLowerCase();
      const filteredResults = results.filter(result =>
        (!candidateQuery ||
          String(result.name || '').toLowerCase().includes(candidateQuery) ||
          String(result.email || '').toLowerCase().includes(candidateQuery)) &&
        (!resultQuery || (result.passed ? 'passed' : 'failed') === resultQuery) &&
        (!dateQuery || dateFilterValue(result.submittedAt) === dateQuery) &&
        (!locationQuery || String(result.location || '').toLowerCase() === locationQuery)
      );
      if (resetSelection) selectedResults.clear();
      filteredResultsForExport = filteredResults;
      const pageCount = Math.max(1, Math.ceil(filteredResults.length / RESULTS_PER_PAGE));
      currentPage = Math.min(currentPage, pageCount);
      const pageStart = (currentPage - 1) * RESULTS_PER_PAGE;
      visibleResults = filteredResults.slice(pageStart, pageStart + RESULTS_PER_PAGE);
      visibleCheckboxes = [];
      if (selectionEnabled) {
        selectAllButton.textContent = filteredResults.length > 0 && filteredResults.every(result => selectedResults.has(result.id))
          ? 'Deselect All'
          : 'Select All';
        selectAllButton.disabled = filteredResults.length === 0;
        deleteButton.disabled = selectedResults.size === 0;
      }
      exportButton.disabled = filteredResults.length === 0;
      tbody.textContent = '';
      filterEmptyState.hidden = filteredResults.length > 0 || results.length === 0;
      resultsPagination.hidden = filteredResults.length <= RESULTS_PER_PAGE;
      resultsPreviousPage.disabled = currentPage <= 1;
      resultsNextPage.disabled = currentPage >= pageCount;
      resultsPageStatus.textContent = filteredResults.length
        ? `Page ${currentPage} of ${pageCount} · Showing ${pageStart + 1}–${Math.min(pageStart + RESULTS_PER_PAGE, filteredResults.length)} of ${filteredResults.length} candidates`
        : 'No candidates to display.';
      visibleResults.forEach((result, index) => {
        const row = document.createElement('tr');
        if (selectionEnabled) {
          const selectionCell = document.createElement('td');
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'result-select';
          checkbox.checked = selectedResults.has(result.id);
          checkbox.setAttribute('aria-label', `Select result for ${result.name || 'candidate'}`);
          row.classList.toggle('result-selected', checkbox.checked);
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) selectedResults.add(result.id);
            else selectedResults.delete(result.id);
            row.classList.toggle('result-selected', checkbox.checked);
            deleteButton.disabled = selectedResults.size === 0;
            selectAllButton.textContent = filteredResults.length > 0 && filteredResults.every(item => selectedResults.has(item.id))
              ? 'Deselect All'
              : 'Select All';
          });
          visibleCheckboxes.push(checkbox);
          selectionCell.appendChild(checkbox);
          row.appendChild(selectionCell);
        }
        [
          String(pageStart + index + 1),
          result.name,
          result.email || 'Not recorded',
          result.location,
          formatDate(result.submittedAt),
          formatTime(result.submittedAt),
          formatDuration(result.durationMs),
          String(result.score),
          `${result.percentage}%`
        ].forEach(value => {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.appendChild(cell);
        });
        const statusCell = document.createElement('td');
        const status = document.createElement('span');
        status.className = `status ${result.passed ? 'status-passed' : 'status-failed'}`;
        status.textContent = result.passed ? 'Passed' : 'Not passed';
        statusCell.appendChild(status);
        row.appendChild(statusCell);

        const reportCell = document.createElement('td');
        const viewButton = document.createElement('button');
        viewButton.type = 'button';
        viewButton.className = 'button button-secondary button-small';
        viewButton.textContent = 'View result';
        viewButton.addEventListener('click', () => {
          try {
            openResultReport(result);
          } catch (error) {
            console.error('Unable to open PDM assessment result report:', error);
            showMessage(message, 'Unable to open the result report. Close any open report and try again.');
          }
        });
        reportCell.appendChild(viewButton);
        row.appendChild(reportCell);
        tbody.appendChild(row);
      });
    }

    if (selectionEnabled) {
      selectAllButton.addEventListener('click', () => {
        const shouldSelectAll = filteredResultsForExport.some(result => !selectedResults.has(result.id));
        filteredResultsForExport.forEach(result => {
          if (shouldSelectAll) selectedResults.add(result.id);
          else selectedResults.delete(result.id);
        });
        visibleCheckboxes.forEach(checkbox => {
          checkbox.checked = shouldSelectAll;
          checkbox.closest('tr').classList.toggle('result-selected', shouldSelectAll);
        });
        deleteButton.disabled = selectedResults.size === 0;
        selectAllButton.textContent = shouldSelectAll ? 'Deselect All' : 'Select All';
      });

      deleteButton.addEventListener('click', async () => {
        const selectedIds = [...selectedResults];
        if (selectedIds.length === 0) return;
        if (!window.confirm(`Delete ${selectedIds.length} selected assessment result${selectedIds.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
        deleteButton.disabled = true;
        try {
          for (let start = 0; start < selectedIds.length; start += 450) {
            const batch = writeBatch(adminDb);
            selectedIds.slice(start, start + 450).forEach(id => batch.delete(doc(adminDb, 'pdmResults', id)));
            await batch.commit();
          }
        } catch (error) {
          console.error('Unable to delete selected PDM assessment results from Firebase:', error);
          showMessage(message, 'Unable to delete the selected results from Firebase. Check Firestore rules and try again.');
          return;
        }

        try {
          const localResults = readResults().filter(result => !result || !selectedIds.includes(String(result.id)));
          localStorage.setItem(RESULTS_KEY, JSON.stringify(localResults));
        } catch (error) {
          console.error('Unable to update the local PDM results cache after cloud deletion:', error);
          showMessage(message, 'The results were deleted from Firebase, but this browser’s local cache could not be updated.');
        }
        results = results.filter(result => !selectedIds.includes(result.id));
        updateSummary();
        renderResults();
      });
    }

    candidateFilter.addEventListener('input', () => {
      currentPage = 1;
      renderResults();
    });
    resultFilter.addEventListener('change', () => {
      currentPage = 1;
      renderResults();
    });
    dateFilter.addEventListener('input', () => {
      currentPage = 1;
      renderResults();
    });
    locationFilter.addEventListener('change', () => {
      currentPage = 1;
      renderResults();
    });
    resultsPreviousPage.addEventListener('click', () => {
      if (currentPage <= 1) return;
      currentPage -= 1;
      renderResults(false);
    });
    resultsNextPage.addEventListener('click', () => {
      currentPage += 1;
      renderResults(false);
    });
    exportButton.addEventListener('click', exportFilteredResults);

    try {
      await migrateLocalPdmResults();
    } catch (error) {
      migrationFailed = true;
      console.error('Unable to migrate local PDM assessment results to Firebase:', error);
      showMessage(message, 'Some previous results from this browser could not be synced. Check your connection and Firestore rules.');
    }

    onSnapshot(collection(adminDb, 'pdmResults'), async snapshot => {
      const resultEntries = await regradeSavedAnswers(snapshot.docs);
      results = resultEntries
        .map(entry => normalizePdmResult(entry.data, entry.id))
        .sort((a, b) => b.submittedAt - a.submittedAt);
      updateSummary();
      renderResults();
      loading.hidden = true;
      if (!migrationFailed && !regradeFailed) message.hidden = true;
    }, error => {
      console.error('Unable to load PDM assessment results from Firebase:', error);
      loading.hidden = true;
      emptyState.hidden = true;
      filterEmptyState.hidden = true;
      showMessage(message, 'Unable to load shared results from Firebase. Confirm Firestore is enabled and its rules allow administrator reads.');
    });
  }

  function initCandidateForm() {
    const form = document.getElementById('candidateForm');
    const message = document.getElementById('candidateMessage');
    const emailField = form.querySelector('input[name="email"]');
    const submitButton = form.querySelector('button[type="submit"]');
    const completedMessage = 'You have already successfully completed the assessment with this email address. Please contact the administrator if you need assistance.';

    function updateCompletionStatus() {
      if (!emailField.value.trim() || !emailField.validity.valid) {
        message.className = 'notice';
        message.hidden = true;
        submitButton.disabled = false;
        return;
      }
      try {
        const completed = hasCompletedAssessment(emailField.value);
        submitButton.disabled = completed;
        if (completed) showSuccessMessage(message, completedMessage);
        else {
          message.className = 'notice';
          message.hidden = true;
        }
      } catch (error) {
        console.error('Unable to check completed PDM assessment history:', error);
        submitButton.disabled = true;
        showMessage(message, 'Assessment history could not be checked in this browser. Please contact the administrator.');
      }
    }

    emailField.addEventListener('input', updateCompletionStatus);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(form);
      const candidate = {
        name: String(data.get('name') || '').trim(),
        email: String(data.get('email') || '').trim(),
        location: String(data.get('location') || '').trim()
      };
      if (!candidate.name || !candidate.email || !candidate.location) {
        showMessage(message, 'Enter the candidate name, email address, and location to continue.');
        return;
      }
      try {
        if (hasCompletedAssessment(candidate.email)) {
          submitButton.disabled = true;
          showSuccessMessage(message, completedMessage);
          return;
        }
      } catch (error) {
        console.error('Unable to check completed PDM assessment history:', error);
        showMessage(message, 'Assessment history could not be checked in this browser. Please contact the administrator.');
        return;
      }
      try {
        localStorage.setItem(CANDIDATE_KEY, JSON.stringify(candidate));
      } catch (error) {
        console.error('Unable to save PDM assessment candidate details:', error);
        showMessage(message, 'Candidate details could not be saved in this browser. Check storage permissions and try again.');
        return;
      }
      window.location.href = 'assessment.html';
    });
  }

  async function initAssessment() {
    let candidate;
    let leaveWarningEnabled = true;
    let copyPasteRestrictionEnabled = true;
    const message = document.getElementById('assessmentMessage');
    try {
      const stored = localStorage.getItem(CANDIDATE_KEY);
      candidate = stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error('Unable to read PDM assessment candidate details:', error);
      showMessage(message, 'Candidate information could not be read from this browser. Please return to the candidate details page.');
      return;
    }
    if (!candidate || !candidate.name || !candidate.email || !candidate.location) {
      window.location.replace('candidate.html');
      return;
    }
    try {
      await getPdmCandidateUser();
      const warningSettings = await getDoc(doc(candidateDb, WARNING_SETTINGS_COLLECTION, WARNING_SETTINGS_DOCUMENT));
      const settings = warningSettings.exists() ? warningSettings.data() : {};
      leaveWarningEnabled = settings[LEAVE_WARNING_FIELD] !== false;
      copyPasteRestrictionEnabled = settings[COPY_PASTE_RESTRICTION_FIELD] !== false;
    } catch (error) {
      console.error('Unable to load the assessment warning setting:', error);
      showMessage(message, 'Assessment settings could not be loaded. Leave warnings will remain enabled and copy/paste will remain restricted.');
    }
    document.getElementById('candidateName').textContent = candidate.name;
    const fields = [...document.querySelectorAll('[data-answer]')];
    const blockClipboardAction = event => event.preventDefault();
    const blockAnswerTransfer = event => {
      if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') {
        event.preventDefault();
      }
    };
    function applyCopyPasteRestriction(enabled) {
      fields.forEach(field => {
        const method = enabled ? 'addEventListener' : 'removeEventListener';
        field[method]('copy', blockClipboardAction);
        field[method]('cut', blockClipboardAction);
        field[method]('paste', blockClipboardAction);
        field[method]('drop', blockClipboardAction);
        field[method]('beforeinput', blockAnswerTransfer);
      });
    }
    applyCopyPasteRestriction(copyPasteRestrictionEnabled);
    const identity = candidateIdentity(candidate);
    let progressStore;
    try {
      progressStore = readProgressStore();
    } catch (error) {
      console.error('Unable to read saved PDM assessment progress:', error);
      showMessage(message, 'Saved assessment progress could not be read from this browser. Check browser storage and try again.');
      return;
    }
    const savedProgress = progressStore.find(progress => progress && progress.identity === identity);
    let remainingMs = ASSESSMENT_DURATION_MS;
    let savedAnswers = {};
    let awayCount = Number.isInteger(savedProgress && savedProgress.awayCount)
      ? Math.max(0, savedProgress.awayCount)
      : Number.isInteger(savedProgress && savedProgress.tabSwitchCount)
        ? Math.max(0, savedProgress.tabSwitchCount)
        : 0;
    if (!leaveWarningEnabled) awayCount = 0;
    if (savedProgress) {
      const savedRemaining = Number(savedProgress.remainingMs);
      if (Number.isFinite(savedRemaining) && savedRemaining >= 0) remainingMs = savedRemaining;
      if (savedProgress.answers && typeof savedProgress.answers === 'object' && !Array.isArray(savedProgress.answers)) {
        savedAnswers = savedProgress.answers;
      }
    }
    fields.forEach(field => {
      const savedValue = savedAnswers[field.dataset.answer];
      if (typeof savedValue === 'string') field.value = savedValue;
    });
    fields.filter(field => typeof field.placeholder === 'string' && field.placeholder.includes('MM/DD/YYYY')).forEach(field => {
      field.addEventListener('input', () => formatDateInput(field));
    });
    const form = document.getElementById('assessmentForm');
    const timer = document.getElementById('assessmentTimer');
    const timeReminder = document.getElementById('timeReminder');
    const timeReminderMessage = document.getElementById('timeReminderMessage');
    const dismissTimeReminder = document.getElementById('dismissTimeReminder');
    const submitButton = form.querySelector('button[type="submit"]');
    const assessmentShell = document.querySelector('.assessment-shell');
    const awayWarningDialog = document.getElementById('assessmentAwayDialog');
    const awayWarningCount = document.getElementById('assessmentAwayCount');
    const awayWarningContinue = document.getElementById('assessmentAwayContinue');
    const deadline = Date.now() + remainingMs;
    let timeExpired = false;
    let submitted = false;
    let saving = false;
    let pendingResult = null;
    let timerInterval;
    let timeReminderTimeout;
    let tenMinuteReminderShown = false;
    let fiveMinuteReminderShown = false;
    let progressSaveWarningShown = false;
    let awayWarningPending = false;
    let awayFromAssessment = false;
    let showingAwayWarning = false;
    let awayWarningReturnFocus = null;
    let forcedSubmission = false;
    let leavingAssessment = false;

    function persistProgress(remaining = Math.max(0, deadline - Date.now())) {
      if (submitted) return true;
      const answersSnapshot = {};
      fields.forEach(field => {
        answersSnapshot[field.dataset.answer] = field.value;
      });
      const progress = {
        identity,
        remainingMs: Math.max(0, remaining),
        answers: answersSnapshot,
        awayCount
      };
      const progressIndex = progressStore.findIndex(item => item && item.identity === identity);
      if (progressIndex === -1) progressStore.push(progress);
      else progressStore[progressIndex] = progress;

      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(progressStore));
        progressSaveWarningShown = false;
        return true;
      } catch (error) {
        if (!progressSaveWarningShown) {
          console.error('Unable to save PDM assessment progress:', error);
          showMessage(message, 'Your answers could not be saved for resuming. Check browser storage and keep this page open.');
          progressSaveWarningShown = true;
        }
        return false;
      }
    }

    fields.forEach(field => {
      field.addEventListener('input', () => persistProgress());
      field.addEventListener('change', () => persistProgress());
    });
    window.addEventListener('pagehide', () => persistProgress());
    function closeAwayWarningDialog(restoreFocus = true) {
      if (awayWarningDialog.hidden) return;
      const returnFocus = awayWarningReturnFocus;
      awayWarningDialog.hidden = true;
      assessmentShell.inert = false;
      showingAwayWarning = false;
      awayWarningReturnFocus = null;
      if (!restoreFocus) return;
      const focusTarget = returnFocus && returnFocus !== document.body && !returnFocus.disabled
        ? returnFocus
        : fields.find(field => !field.disabled);
      if (focusTarget) focusTarget.focus();
    }

    onSnapshot(doc(candidateDb, WARNING_SETTINGS_COLLECTION, WARNING_SETTINGS_DOCUMENT), snapshot => {
      const settings = snapshot.exists() ? snapshot.data() : {};
      const enabled = settings[LEAVE_WARNING_FIELD] !== false;
      const restrictCopyPaste = settings[COPY_PASTE_RESTRICTION_FIELD] !== false;
      if (leaveWarningEnabled && !enabled) {
        awayWarningPending = false;
        awayFromAssessment = false;
        awayCount = 0;
        if (showingAwayWarning) closeAwayWarningDialog(false);
        persistProgress();
      }
      leaveWarningEnabled = enabled;
      if (copyPasteRestrictionEnabled !== restrictCopyPaste) {
        copyPasteRestrictionEnabled = restrictCopyPaste;
        applyCopyPasteRestriction(copyPasteRestrictionEnabled);
      }
    }, error => {
      console.error('Unable to monitor the assessment warning setting:', error);
      showMessage(message, 'Assessment settings could not be monitored. Current settings remain in effect.');
    });

    awayWarningContinue.addEventListener('click', () => closeAwayWarningDialog());
    awayWarningDialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        awayWarningContinue.focus();
      }
    });

    function recordAssessmentAway() {
      if (!leaveWarningEnabled || submitted || saving || leavingAssessment || forcedSubmission || showingAwayWarning || awayFromAssessment) return;
      awayFromAssessment = true;
      awayCount = Math.min(awayCount + 1, 5);
      persistProgress();
      if (awayCount >= 5) {
        awayWarningPending = false;
        forcedSubmission = true;
        submitAssessment(false, true);
      } else {
        awayWarningPending = true;
      }
    }

    function handleAssessmentReturn() {
      awayFromAssessment = false;
      if (!awayWarningPending) return;
      awayWarningPending = false;
      showingAwayWarning = true;
      awayWarningReturnFocus = document.activeElement;
      awayWarningCount.textContent = `Warning ${awayCount} of 4`;
      assessmentShell.inert = true;
      awayWarningDialog.hidden = false;
      awayWarningContinue.focus();
    }

    window.addEventListener('blur', recordAssessmentAway);
    window.addEventListener('focus', handleAssessmentReturn);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') recordAssessmentAway();
      else handleAssessmentReturn();
    });
    document.querySelector('.candidate-chip a').addEventListener('click', event => {
      if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        leavingAssessment = true;
      }
    });
    document.getElementById('logoutButton').addEventListener('click', () => {
      if (!persistProgress()) return;
      try {
        localStorage.removeItem(CANDIDATE_KEY);
      } catch (error) {
        console.error('Unable to log out of the PDM assessment:', error);
        showMessage(message, 'You could not be logged out because browser storage is unavailable. Please try again.');
        return;
      }
      leavingAssessment = true;
      window.location.href = 'candidate.html';
    });

    async function submitAssessment(expired = false, force = false) {
      if (submitted) return;
      if (saving) {
        if (expired) timeExpired = true;
        return;
      }
      if (force) forcedSubmission = true;
      if (expired || forcedSubmission) closeAwayWarningDialog(false);
      const requiredFields = fields.filter(field => field.required);
      if (!expired && !forcedSubmission && !requiredFields.every(field => field.value.trim())) {
        showMessage(message, 'Please answer every question before submitting.');
        const firstEmpty = requiredFields.find(field => !field.value.trim());
        if (firstEmpty) firstEmpty.focus();
        return;
      }
      if (expired) {
        timeExpired = true;
        fields.forEach(field => { field.disabled = true; });
        timer.textContent = '00:00';
        timer.setAttribute('aria-label', 'Time expired');
        timer.classList.add('timer-expired');
        submitButton.disabled = true;
        showMessage(message, 'Time is up. Your answers are being submitted.');
      } else if (forcedSubmission) {
        fields.forEach(field => { field.disabled = true; });
        submitButton.disabled = true;
        showMessage(message, 'You switched away from the assessment too many times. Your answers are being submitted.');
      }
      if (!pendingResult) {
        const score = fields.reduce((total, field) => {
          if (field.dataset.ungraded === 'true') return total;
          const weight = Number(field.dataset.weight || 1);
          return total + (isCorrect(field.dataset.answer, field.value) ? weight : 0);
        }, 0);
        const percentage = Math.round(score / TOTAL_POINTS * 100);
        const sections = [...document.querySelectorAll('.question-section')].map(section => {
          const passageElement = section.querySelector('.assessment-passage');
          const contextElement = passageElement ? null : section.querySelector('.section-title > div');
          const context = contextElement
            ? [...contextElement.children]
              .filter(element => element.tagName !== 'H2')
              .map(element => element.innerText.trim())
              .filter(Boolean)
              .join('\n\n')
            : '';
          const serializePassageLine = element => [...element.childNodes].map(node => ({
            text: node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR' ? '\n' : node.textContent,
            bold: node.nodeType === Node.ELEMENT_NODE && node.tagName === 'STRONG'
          })).filter(part => part.text);
          const passageParagraphs = passageElement ? [...passageElement.querySelectorAll('p')] : [];
          const passage = passageElement ? {
            heading: passageElement.querySelector('h2')?.innerText.trim() || '',
            introduction: serializePassageLine(passageParagraphs[0]),
            additionalParagraphs: passageParagraphs.slice(1).map(serializePassageLine),
            bullets: [...passageElement.querySelectorAll('li')].map(serializePassageLine)
          } : null;
          const hasGroupedScenarios = section.querySelector('[data-scenario-group]') !== null;
          const scenarios = hasGroupedScenarios ? [] : [...section.querySelectorAll('.education-scenarios > p')]
            .map(paragraph => paragraph.innerText.trim());
          const ruleList = section.querySelector('.rule-list');
          const contextualRuleList = ruleList ? null : section.querySelector('.education-context, .scenario-context');
          const ruleGroups = ruleList ? [...ruleList.children].reduce((groups, element) => {
            if (element.tagName === 'STRONG') {
              groups.push({ heading: element.innerText.trim(), items: [] });
            } else if (element.tagName === 'UL') {
              const items = [...element.children].flatMap(item => {
                const nestedSteps = [...item.children].find(child => child.tagName === 'OL');
                if (!nestedSteps) return [item.innerText.trim()];
                const heading = [...item.childNodes]
                  .filter(node => node.nodeType === Node.TEXT_NODE)
                  .map(node => node.textContent)
                  .join('')
                  .trim();
                return [heading, ...[...nestedSteps.children].map(step => step.innerText.trim())];
              });
              if (groups.length) groups[groups.length - 1].items.push(...items);
              else groups.push({ heading: '', items });
            }
            return groups;
          }, []) : null;
          const contextualRuleUl = contextualRuleList && contextualRuleList.querySelector(':scope > ul');
          const rules = ruleList
            ? {
              heading: '',
              groups: ruleGroups,
              items: ruleGroups.flatMap(group => [group.heading, ...group.items].filter(Boolean)),
              note: section.querySelector('.credentialing-context > p')?.innerText.trim() || ''
            }
            : contextualRuleUl
              ? {
                heading: contextualRuleList.querySelector('h2')?.innerText.trim() || 'Rules:',
                items: [
                  ...[...contextualRuleUl.children].map(item => item.innerText.trim()),
                  ...[...contextualRuleList.children]
                    .filter(element => element.tagName === 'P')
                    .map(paragraph => paragraph.innerText.trim())
                ]
              }
              : null;
          const reportContext = rules ? '' : context;
          const tableInstruction = section.querySelector('.credentialing-table-instruction')?.innerText.trim() || '';
          const tables = [...section.querySelectorAll('.answer-table')].map(table => ({
            headers: [...table.querySelectorAll('thead th')].map(header => header.innerText.trim()),
            rows: [...table.tBodies].flatMap(body => [...body.rows].map(row =>
              [...row.cells].map(cell => {
                const field = cell.querySelector('[data-answer]');
                return field
                    ? {
                      text: field.value.trim(),
                      correct: field.dataset.ungraded === 'true' ? null : isCorrect(field.dataset.answer, field.value),
                      correctAnswer: correctAnswers[field.dataset.answer]
                    }
                  : { text: cell.innerText.trim() };
              })
            ))
          }));
          return {
            title: section.querySelector('.credentialing-context h2, .education-context h2, .scenario-context h2')?.textContent.trim()
              || section.querySelector('.section-title h2')?.textContent.trim()
              || '',
            number: section.querySelector('.section-title > span')?.innerText.trim() || '',
            marks: section.querySelector('.section-title > b')?.innerText.trim() || '',
            context: reportContext,
            ...(passage ? { passage } : {}),
            rules,
            tableInstruction,
            scenarios,
            tables,
            questions: [...section.querySelectorAll('[data-answer]')].map(field => {
              const answer = field.value.trim();
              const scenarioGroup = field.closest('[data-scenario-group]');
              const scenarioElements = scenarioGroup && [...scenarioGroup.querySelectorAll('.education-scenarios > p')];
              const scenario = scenarioGroup && scenarioGroup.querySelector('[data-answer]') === field && scenarioElements && scenarioElements.length
                ? scenarioElements.map(paragraph => paragraph.innerText.trim()).filter(Boolean).join('\n\n')
                : '';
              const gradedAnswer = {
                answerId: field.dataset.answer,
                answer,
                correct: field.dataset.ungraded === 'true' ? null : isCorrect(field.dataset.answer, answer),
                correctAnswer: correctAnswers[field.dataset.answer],
                ...(scenario ? { scenario } : {})
              };
              const label = field.closest('label');
              const labelText = label && label.querySelector('span');
              if (labelText) {
                const questionGroup = field.closest('.question');
                const parentPrompt = questionGroup && questionGroup !== label
                  ? [...questionGroup.children].find(child => child.tagName === 'SPAN')?.innerText.trim()
                  : '';
                return {
                  ...gradedAnswer,
                  prompt: parentPrompt ? `${parentPrompt} — ${labelText.textContent.trim()}` : labelText.textContent.trim()
                };
              }

              const row = field.closest('tr');
              if (row) {
                const headers = [...section.querySelectorAll('thead th')].map(header => header.textContent.trim());
                const columnIndex = [...row.cells].findIndex(cell => cell.contains(field));
                const rowContext = [...row.cells].slice(0, 3)
                  .map((cell, index) => `${headers[index]}: ${cell.textContent.trim()}`)
                  .join('; ');
                return {
                  ...gradedAnswer,
                  prompt: `${rowContext}; ${headers[columnIndex]}`,
                };
              }
              return { ...gradedAnswer, prompt: field.getAttribute('aria-label') || 'Answer' };
            })
          };
        });
        pendingResult = {
          id: createResultId(),
          name: candidate.name,
          email: candidate.email,
          location: candidate.location,
          score,
          total: TOTAL_POINTS,
          percentage,
          passed: score >= PASSING_SCORE,
          submittedAt: Date.now(),
          durationMs: Math.min(
            ASSESSMENT_DURATION_MS,
            Math.max(0, ASSESSMENT_DURATION_MS - Math.max(0, deadline - Date.now()))
          ),
          sections
        };
      }

      saving = true;
      fields.forEach(field => { field.disabled = true; });
      submitButton.disabled = true;
      showMessage(message, 'Saving your result to the shared assessment database...');
      try {
        await savePdmResult(pendingResult);
      } catch (error) {
        saving = false;
        console.error('Unable to sync PDM assessment result to Firebase:', error);
        submitButton.disabled = false;
        submitButton.textContent = 'Retry syncing result';
        const syncError = error && error.code
          ? ` (${error.code})`
          : '';
        showMessage(
          message,
          `Your result could not sync to Firebase${syncError}. Check your connection and Firestore rules, then try again; your answers are still on this page.`
        );
        return;
      }

      submitted = true;
      saving = false;
      clearInterval(timerInterval);
      try {
        const results = readResults();
        if (!results.some(result => result && result.id === pendingResult.id)) {
          results.push({ ...pendingResult, cloudSynced: true });
        }
        localStorage.setItem(RESULTS_KEY, JSON.stringify(results));
      } catch (error) {
        console.error('Unable to update the local PDM results cache after Firebase sync:', error);
      }
      const progressIndex = progressStore.findIndex(item => item && item.identity === identity);
      if (progressIndex !== -1) {
        const [completedProgress] = progressStore.splice(progressIndex, 1);
        try {
          localStorage.setItem(PROGRESS_KEY, JSON.stringify(progressStore));
        } catch (cleanupError) {
          progressStore.splice(progressIndex, 0, completedProgress);
          console.error('Unable to clear submitted PDM assessment progress:', cleanupError);
        }
      }
      window.location.href = 'result.html';
    }

    function updateTimer() {
      if (submitted || timeExpired) return;
      const remaining = Math.max(0, deadline - Date.now());
      if (remaining > 0 && remaining <= 5 * 60 * 1000 && !fiveMinuteReminderShown) {
        tenMinuteReminderShown = true;
        fiveMinuteReminderShown = true;
        timeReminderMessage.textContent = `${Math.ceil(remaining / 60000)} minutes left. Please keep an eye on the time and finish your assessment.`;
        timeReminder.hidden = false;
        clearTimeout(timeReminderTimeout);
        timeReminderTimeout = window.setTimeout(() => { timeReminder.hidden = true; }, 8000);
      } else if (remaining > 5 * 60 * 1000 && remaining <= 10 * 60 * 1000 && !tenMinuteReminderShown) {
        tenMinuteReminderShown = true;
        timeReminderMessage.textContent = `${Math.ceil(remaining / 60000)} minutes left. Please keep an eye on the time as you complete your assessment.`;
        timeReminder.hidden = false;
        clearTimeout(timeReminderTimeout);
        timeReminderTimeout = window.setTimeout(() => { timeReminder.hidden = true; }, 8000);
      }
      const secondsRemaining = Math.ceil(remaining / 1000);
      const minutes = Math.floor(secondsRemaining / 60);
      const seconds = secondsRemaining % 60;
      timer.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      timer.setAttribute('aria-label', `${minutes} minutes ${seconds} seconds remaining`);
      timer.classList.toggle('timer-warning', remaining > 0 && remaining <= 5 * 60 * 1000);
      persistProgress(remaining);
      if (remaining === 0) {
        clearInterval(timerInterval);
        timeExpired = true;
        submitAssessment(true);
      }
    }

    dismissTimeReminder.addEventListener('click', () => {
      clearTimeout(timeReminderTimeout);
      timeReminder.hidden = true;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      submitAssessment(timeExpired, forcedSubmission);
    });
    timerInterval = window.setInterval(updateTimer, 1000);
    if (leaveWarningEnabled && awayCount >= 5) {
      forcedSubmission = true;
      submitAssessment(false, true);
    } else {
      updateTimer();
    }
  }

  const page = document.body.dataset.page;
  if (page === 'results') document.addEventListener('pdm-admin-authenticated', initResults, { once: true });
  if (page === 'candidate') initCandidateForm();
  if (page === 'assessment') {
    initAssessment().catch(error => {
      console.error('Unable to initialize the PDM assessment:', error);
      showMessage(document.getElementById('assessmentMessage'), 'The assessment could not be initialized. Refresh the page or contact the administrator.');
    });
  }
})();

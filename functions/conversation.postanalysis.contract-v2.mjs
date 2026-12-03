// Offline candidate only. The frozen v1 contract and all runtime imports stay unchanged.
import assert from 'node:assert/strict';
import {CENTERS, RUBRICS, PROMPT as BASE_PROMPT, prepareContract as prepareBase,
  decode as decodeBase} from './conversation.postanalysis.contract.mjs';

export {CENTERS, RUBRICS};
export const VERSION = 'postanalysis-branched-2';
export const SCHEMA_NAME = 'vibelink_postanalysis_branched_2';
export const EXPLANATION_RULE = 'For EACH cell of ALL six centers, in either branch, reflection is the explanation of that cell, not the Reflection rubric. Write a concrete justification in the supplied conversation language (for mixed, use the language of the evaluated turn). After trimming leading and trailing whitespace it MUST contain 1 to 160 Unicode characters. Never leave it empty, blank or a placeholder; repeating the center name or verdict is not a justification. For support/counter, explain how the selected fragments show the stated behavior. For abstain, explain what specifically prevents a verdict here; missing names the concrete absent information or opportunity, without evidence fields. The existing limit and language requirements for missing are unchanged.';
const oldTextRule = 'Reflection and missing are each at most 160 Unicode characters in the supplied language; no placeholders, scores or structural recomputation.';
assert(BASE_PROMPT.endsWith(oldTextRule), 'frozen-text-rule-changed');
export const PROMPT = BASE_PROMPT.slice(0, -oldTextRule.length) +
  'Missing is at most 160 Unicode characters in the supplied language; no placeholders, scores or structural recomputation.\n' + EXPLANATION_RULE;

function eachExplanationSchema(schema, fn) {
  for (const target of Object.values(schema.properties.targets.properties)) {
    for (const center of CENTERS) {
      const cell = target.properties.centers.properties[center];
      for (const branch of cell.anyOf ?? [cell]) {
        assert(branch.required.includes('reflection'));
        fn(branch.properties.reflection, branch.properties);
      }
    }
  }
}

export function prepareContract(source) {
  const base = prepareBase(source), schema = structuredClone(base.schema);
  // Standard JSON Schema keyword, exercised offline only. It rejects literal "",
  // not whitespace-only strings; compatibility with DeepInfra is unconfirmed.
  eachExplanationSchema(schema, (reflection, properties) => {
    properties.reflection = {...reflection, minLength: 1};
  });
  return {...base, version: VERSION, schema, payload: {...base.payload, version: VERSION}};
}

// Obvious standalone stubs only. Language, relevance and paraphrases of the
// verdict require semantic review, not a guess from individual words.
const placeholders = new Set(['todo', 'tbd', 'na', 'n a', 'not applicable', 'placeholder',
  'missing evidence', 'lipsesc dovezi', 'fara explicatie', 'no explanation',
  'de completat', 'de justificat', 'insert explanation here', 'add explanation here',
  'explicatie aici', 'justificare aici', 'explanation here', 'reflection here',
  'support', 'support observed', 'counter', 'counter observed', 'abstain',
  'abstain no opportunity', 'abstain unresolved reference', 'abstain generic reply',
  'abstain insufficient evidence', 'no opportunity', 'insufficient evidence',
  'sustine', 'sustinere', 'contrazice', 'abtinere', 'explicatie', 'justificare',
  'clarity', 'continuity', 'listening', 'expression', 'repair', 'reflection',
  'claritate', 'continuitate', 'ascultare', 'exprimare', 'clarificare', 'reflectie']);

function placeholder(value) {
  const key = value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return !key || placeholders.has(key);
}

export function decode(raw, prepared, {complete = true} = {}) {
  assert.equal(prepared.version, VERSION);
  let wire;
  try { wire = JSON.parse(raw); } catch {
    return {version: VERSION, status: complete ? 'invalid' : 'incomplete', errors: ['invalid-json'],
      cells: [], semanticValidation: false, productScoresEnabled: false};
  }

  // Reuse the frozen structural/locator validator. Enforce the sole added schema
  // keyword on the original wire value, before trimming a copy for local checks.
  const baseSchema = structuredClone(prepared.schema), addedSchemaErrors = [];
  eachExplanationSchema(baseSchema, (reflection, properties) => {
    const {minLength, ...base} = reflection;
    assert.equal(minLength, 1, 'unexpected-explanation-schema');
    properties.reflection = base;
  });
  const short = new Set(), stubs = new Set();
  for (const t of prepared.targets) for (const center of CENTERS) {
    const cell = wire?.targets?.[t.id]?.centers?.[center];
    if (typeof cell?.reflection !== 'string') continue; // Missing/type checks are inherited.
    const key = t.id + ':' + center;
    if (cell.reflection.length === 0) {
      short.add(key);
      addedSchemaErrors.push('$.targets.' + t.id + '.centers.' + center + '.reflection:minLength');
    }
    cell.reflection = cell.reflection.trim();
    if (placeholder(cell.reflection)) stubs.add(key);
  }
  const result = decodeBase(JSON.stringify(wire), {...prepared, schema: baseSchema}, {complete});
  const cells = result.cells.map(c => {
    const key = c.targetId + ':' + c.center;
    const errors = new Set(c.errors);
    if (short.has(key)) errors.add('schema');
    if (stubs.has(key)) errors.add('reflection-text');
    return errors.size ? {...c, valid: false, errors: [...errors], value: null} : c;
  });
  const errors = [...result.errors, ...addedSchemaErrors];
  return {...result, version: VERSION, status: !complete ? 'incomplete' :
    errors.length || cells.some(c => !c.valid) ? 'invalid' : 'complete', errors, cells};
}

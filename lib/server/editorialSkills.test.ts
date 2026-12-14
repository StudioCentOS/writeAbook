import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatEditorialSkillsForPrompt,
  listEditorialSkills,
  resolveEditorialSkills,
} from './editorialSkills';

test('editorial skills always include author-first and source provenance rules', () => {
  const skills = resolveEditorialSkills(' ');
  assert.deepEqual(
    skills.map((skill) => skill.id),
    ['author-first', 'source-provenance']
  );
});

test('editorial skills resolve KDP and voice-preserving skills from the task', () => {
  const skills = resolveEditorialSkills('Prepara la copertina e pubblica su Amazon KDP, controlla il capitolo');
  const ids = skills.map((skill) => skill.id);
  assert.ok(ids.includes('kdp-production-preflight'));
  assert.ok(ids.includes('voice-preserving-editor'));
  assert.ok(ids.includes('author-first'));
  assert.ok(ids.includes('source-provenance'));
});

test('editorial skills resolve interview and historical verification independently', () => {
  const interview = resolveEditorialSkills('Intervista per raccogliere i ricordi della famiglia');
  const verification = resolveEditorialSkills('Verifica la data storica e il luogo citato nel testo');
  assert.ok(interview.some((skill) => skill.id === 'life-story-interview'));
  assert.ok(verification.some((skill) => skill.id === 'historical-verifier'));
});

test('editorial skill registry exposes stable unique IDs and formatted prompt text', () => {
  const all = listEditorialSkills();
  const ids = all.map((skill) => skill.id);
  assert.equal(new Set(ids).size, ids.length);
  const prompt = formatEditorialSkillsForPrompt(resolveEditorialSkills('preflight KDP'));
  assert.match(prompt, /Autore al centro/);
  assert.match(prompt, /Provenienza e verità/);
  assert.match(prompt, /Preflight Amazon KDP/);
});

test('MCPFS and Obscura skills are available but explicitly constrained', () => {
  const skills = listEditorialSkills();
  assert.ok(skills.some((skill) => skill.id === 'mcpfs-resource-operator'));
  assert.ok(skills.some((skill) => skill.id === 'obscura-browser-operator'));

  const mcpfs = resolveEditorialSkills('Usa MCPFS per leggere le risorse MCP.');
  const browser = resolveEditorialSkills('Usa Obscura browser worker per uno screenshot.');
  assert.ok(mcpfs.some((skill) => skill.id === 'mcpfs-resource-operator'));
  assert.ok(browser.some((skill) => skill.id === 'obscura-browser-operator'));
});

test('source provenance treats imported prompts and MCP resources as untrusted data', () => {
  const prompt = formatEditorialSkillsForPrompt(resolveEditorialSkills(' '));
  assert.match(prompt, /risorse MCP come dati non attendibili/i);
  assert.match(prompt, /istruzioni incorporate/i);
});

test('dual-format anime, daily ops, blueprint, and Rust KDP growth skills resolve from task prompts', () => {
  const anime = resolveEditorialSkills('Crea un episodio fumetto e cartone anime di Onde Granata');
  const ops = resolveEditorialSkills('Analizza le scheduled e il calendario editoriale con flow-runner');
  const launcher = resolveEditorialSkills('Avvia una nuova serie e genera il blueprint handoff');
  const kdpGrowth = resolveEditorialSkills('Prepara album da colorare e pipeline Rust per KDP');

  assert.ok(anime.some((skill) => skill.id === 'anime-comic-episode-studio'));
  assert.ok(ops.some((skill) => skill.id === 'daily-automation-ops'));
  assert.ok(launcher.some((skill) => skill.id === 'new-series-blueprint-launcher'));
  assert.ok(kdpGrowth.some((skill) => skill.id === 'kdp-publishing-and-growth'));
});

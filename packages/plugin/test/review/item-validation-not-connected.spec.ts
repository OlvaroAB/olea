/**
 * F2.23: `item-validation.judge.v1` is in the task catalogue and nothing in this app asks it. The
 * session's check still has no judge, so what she sees is what she saw before the id existed. A
 * change that connects a judge takes this file away with it.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TASK_IDS } from 'olea-contracts';
import { describe, expect, it } from 'vitest';

const source = (pkg: string): string =>
  fileURLToPath(new URL(`../../../${pkg}/src`, import.meta.url));

const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
    .map((name) => join(dir, name));

describe('the item check has no caller', () => {
  it('no source file of the plugin or of core names the task', () => {
    const files = [...filesUnder(source('plugin')), ...filesUnder(source('core'))];
    expect(files.length).toBeGreaterThan(100);
    const naming = files.filter((file) => {
      const text = readFileSync(file, 'utf8');
      return (
        text.includes(TASK_IDS.ITEM_VALIDATION_JUDGE) || text.includes('ITEM_VALIDATION_JUDGE')
      );
    });
    expect(naming).toEqual([]);
  });

  it('the session composes the check with no judge', () => {
    const text = readFileSync(join(source('plugin'), 'review/open-session.ts'), 'utf8');
    const composed = text.split('createItemValidationProposalReader(').slice(1);
    expect(composed).toHaveLength(1);
    expect(composed[0]?.slice(0, composed[0].indexOf('});'))).toContain('judge: null,');
  });
});

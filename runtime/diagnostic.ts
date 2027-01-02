import { stripVTControlCharacters as plain } from 'node:util';
import type { Diagnostic } from '../command.js';

export function failureCode(value: number) {
  return Number.isInteger(value) && value > 0 && value <= 255 ? value : 1;
}

// Only copy public diagnostic fields. Errors can carry credentials, child output and cycles.
export function diagnostic(input: string | Diagnostic): Diagnostic {
  if (typeof input === 'string') return { message: plain(input) };
  const { message, reason, impact, steps, link } = input;
  return {
    message: plain(message),
    reason: reason && plain(reason),
    impact: impact && plain(impact),
    steps: steps?.map((step) => plain(step)),
    link: link && plain(link),
  };
}

export class Failure extends Error {
  constructor(
    readonly problem: Diagnostic,
    readonly code: number,
  ) {
    super(problem.message);
  }
}

export function formatDiagnostic(label: string, problem: Diagnostic) {
  const lines = [label + ': ' + problem.message];
  if (problem.reason) lines.push('  reason: ' + problem.reason);
  if (problem.impact) lines.push('  impact: ' + problem.impact);
  if (problem.steps?.length) {
    lines.push('  next steps:');
    problem.steps.forEach((step, index) => lines.push('    ' + (index + 1) + '. ' + step));
  }
  if (problem.link) lines.push('  help: ' + problem.link);
  return lines.join('\n');
}

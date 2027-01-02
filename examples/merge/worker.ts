import { combine } from './engine.js';

// The shell launchers resolve their native flags before handing off the merge.
try {
  const [strategy, compact, ...files] = process.argv.slice(2);
  if (!strategy || !compact) throw Error('expected an array strategy and output mode');
  process.stdout.write(
    combine(files, strategy, compact === 'on', (message) =>
      process.stderr.write('warning: ' + message + '\n'),
    ) + '\n',
  );
} catch (error) {
  process.stderr.write('error: ' + (error instanceof Error ? error.message : String(error)) + '\n');
  process.exitCode = 1;
}

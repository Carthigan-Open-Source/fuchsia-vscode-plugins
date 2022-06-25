
import { saveFidlSyntax } from './generate_fidl_syntax';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Main entry point to generate resources
 */
async function main() {
  const syntaxPath = path.resolve(__dirname, '../../resources/generated/syntax');
  console.log(`Generating resources at: ${syntaxPath}`);

  await fs.promises.mkdir(syntaxPath, { recursive: true })
    .then(() => saveFidlSyntax(`${syntaxPath}/fidl.tmLanguage.json`));
}

main();

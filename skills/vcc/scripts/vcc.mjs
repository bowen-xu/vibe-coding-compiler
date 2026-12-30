#!/usr/bin/env node
import { runCli } from './cli.mjs';
runCli(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});

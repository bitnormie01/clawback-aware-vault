import { pathToFileURL } from "node:url";
import type { Chain } from "./chain.js";
import { type Config, loadConfig } from "./config.js";
import { DemoStop, stopFrom } from "./errors.js";
import { newRecord, writeRecord } from "./record.js";
import { figuresTable, stepLine } from "./report.js";
import { runScenario } from "./scenario.js";
import { createTestnetChain } from "./testnet.js";

/**
 * Runs the scenario, always writes the record, prints the table.
 * Returns 0 for a complete run and 1 for a stopped one.
 */
export async function run(chain: Chain, config: Config, print: (line: string) => void = console.log, now: () => Date = () => new Date()): Promise<number> {
  const record = newRecord(now());
  let code = 0;
  try {
    await runScenario(chain, record, (step) => print(stepLine(step, config.horizonUrl)));
    record.status = "complete";
  } catch (err) {
    const stop: DemoStop = stopFrom(record.steps.at(-1)?.name ?? "start", err);
    record.status = "stopped";
    record.stoppedAt = stop.hint === undefined ? { step: stop.step, reason: stop.reason } : { step: stop.step, reason: stop.reason, hint: stop.hint };
    print(`STOPPED at ${stop.step}: ${stop.reason}`);
    if (stop.hint !== undefined) print(`hint: ${stop.hint}`);
    code = 1;
  }
  record.finishedAt = now().toISOString();
  await writeRecord(config.recordPath, record);
  print("");
  print(figuresTable(record));
  print("");
  print(`record: ${config.recordPath}`);
  return code;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  process.exitCode = await run(createTestnetChain(config), config);
}

/**
 * Applies or reverts TypeORM migrations against the configured database.
 *
 *   yarn db:migrate          apply pending migrations
 *   yarn db:migrate:revert   revert the most recent migration
 *   yarn db:migrate:status   list applied and pending migrations
 *
 * Reads the same environment variables as the app (see .env.local.example).
 */
import "reflect-metadata"
import { createDataSource } from "../lib/serverless/infrastructure/dataSource"

type Command = "up" | "revert" | "status"

function parseCommand(argument: string | undefined): Command {
  if (argument === undefined || argument === "up") return "up"
  if (argument === "revert" || argument === "status") return argument
  throw new Error(`Unknown command "${argument}". Use up, revert or status.`)
}

async function main(): Promise<void> {
  const command = parseCommand(process.argv[2])
  // Never auto-sync here: the schema must come from the migrations alone.
  const dataSource = await createDataSource({
    synchronize: false,
    logging: ["error", "migration", "schema"],
  }).initialize()
  try {
    if (command === "status") {
      const pending = await dataSource.showMigrations()
      process.stdout.write(pending ? "Pending migrations found.\n" : "Database is up to date.\n")
      return
    }
    if (command === "revert") {
      await dataSource.undoLastMigration({ transaction: "each" })
      return
    }
    const applied = await dataSource.runMigrations({ transaction: "each" })
    process.stdout.write(
      applied.length
        ? `Applied: ${applied.map((migration) => migration.name).join(", ")}\n`
        : "No pending migrations.\n"
    )
  } finally {
    await dataSource.destroy()
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})

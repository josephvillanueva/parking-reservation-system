import type { MigrationInterface, QueryRunner } from "typeorm"

const TABLES = [
  "user",
  "parking_lot",
  "entry_point",
  "parking_slot",
  "vehicle",
  "entry_point_to_parking_slot_distance",
] as const

/**
 * Baseline schema matching the entities. Constraint names follow TypeORM's
 * default naming strategy so later `migration:generate` diffs stay clean.
 *
 * Databases created earlier by `synchronize` already have every table; for
 * them this migration only records itself as applied. A partial schema is
 * refused rather than guessed at.
 */
export class InitialSchema1796688000000 implements MigrationInterface {
  name = "InitialSchema1796688000000"

  public async up(queryRunner: QueryRunner): Promise<void> {
    const existing: string[] = []
    for (const table of TABLES) {
      if (await queryRunner.hasTable(table)) existing.push(table)
    }
    if (existing.length === TABLES.length) return
    if (existing.length > 0) {
      throw new Error(
        `Partial schema found (${existing.join(", ")}). Reconcile it by hand before migrating.`
      )
    }

    await queryRunner.query(
      `CREATE TABLE "user" ("userId" SERIAL NOT NULL, "firstName" text NOT NULL, "lastName" text NOT NULL, "username" text NOT NULL, "password" text NOT NULL, CONSTRAINT "UQ_78a916df40e02a9deb1c4b75edb" UNIQUE ("username"), CONSTRAINT "PK_d72ea127f30e21753c9e229891e" PRIMARY KEY ("userId"))`
    )
    await queryRunner.query(
      `CREATE TABLE "parking_lot" ("id" SERIAL NOT NULL, "entryPointsCount" integer NOT NULL, CONSTRAINT "PK_b229703f7e14d1e22981fb35623" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE TABLE "entry_point" ("id" SERIAL NOT NULL, "name" text NOT NULL, "parkingLotId" integer, CONSTRAINT "PK_e8b39aba5391f1914824cd36cc6" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(`CREATE TYPE "public"."parking_slot_type_enum" AS ENUM('1', '2', '3')`)
    await queryRunner.query(
      `CREATE TABLE "parking_slot" ("id" SERIAL NOT NULL, "type" "public"."parking_slot_type_enum" NOT NULL DEFAULT '1', "isAvailable" boolean NOT NULL DEFAULT true, "parkingLotId" integer, "vehicleId" integer, CONSTRAINT "REL_ff0e756ad82165a0a0d90095f4" UNIQUE ("vehicleId"), CONSTRAINT "PK_e95575350468d6e392985b2bffb" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(`CREATE TYPE "public"."vehicle_size_enum" AS ENUM('1', '2', '3')`)
    await queryRunner.query(
      `CREATE TABLE "vehicle" ("id" SERIAL NOT NULL, "plateNumber" text NOT NULL, "size" "public"."vehicle_size_enum" NOT NULL DEFAULT '1', "checkInTime" TIMESTAMP WITH TIME ZONE NOT NULL, "lastCheckInTime" TIMESTAMP WITH TIME ZONE, "checkOutTime" TIMESTAMP WITH TIME ZONE, "hoursParked" numeric NOT NULL DEFAULT 0, "lastBillPaid" numeric, "totalContinuousBill" numeric NOT NULL DEFAULT 0, "isContinuousRate" boolean NOT NULL DEFAULT false, "lastEntryPointId" integer, "lastParkingLotId" integer, CONSTRAINT "UQ_c435e4bb8a5f02587778084be57" UNIQUE ("plateNumber"), CONSTRAINT "PK_187fa17ba39d367e5604b3d1ec9" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE TABLE "entry_point_to_parking_slot_distance" ("id" SERIAL NOT NULL, "distance" numeric NOT NULL, "parkingSlotId" integer, "entryPointId" integer, CONSTRAINT "PK_0850a86f3a46c98876e16f20ce0" PRIMARY KEY ("id"))`
    )

    await queryRunner.query(
      `ALTER TABLE "entry_point" ADD CONSTRAINT "FK_71464e0d4133f1f9ba5f660c96a" FOREIGN KEY ("parkingLotId") REFERENCES "parking_lot"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "parking_slot" ADD CONSTRAINT "FK_767fc18880cba728634b8957900" FOREIGN KEY ("parkingLotId") REFERENCES "parking_lot"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "parking_slot" ADD CONSTRAINT "FK_ff0e756ad82165a0a0d90095f40" FOREIGN KEY ("vehicleId") REFERENCES "vehicle"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "vehicle" ADD CONSTRAINT "FK_1d6a06d57340b9d7126bf3c8375" FOREIGN KEY ("lastEntryPointId") REFERENCES "entry_point"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "vehicle" ADD CONSTRAINT "FK_ac7fda7b0a3cf55f611923ac540" FOREIGN KEY ("lastParkingLotId") REFERENCES "parking_lot"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "entry_point_to_parking_slot_distance" ADD CONSTRAINT "FK_11f7372b04a67d5c5b70ebfb047" FOREIGN KEY ("parkingSlotId") REFERENCES "parking_slot"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "entry_point_to_parking_slot_distance" ADD CONSTRAINT "FK_edced182ee78a6e70d3ceba742a" FOREIGN KEY ("entryPointId") REFERENCES "entry_point"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "entry_point_to_parking_slot_distance" DROP CONSTRAINT "FK_edced182ee78a6e70d3ceba742a"`)
    await queryRunner.query(`ALTER TABLE "entry_point_to_parking_slot_distance" DROP CONSTRAINT "FK_11f7372b04a67d5c5b70ebfb047"`)
    await queryRunner.query(`ALTER TABLE "vehicle" DROP CONSTRAINT "FK_ac7fda7b0a3cf55f611923ac540"`)
    await queryRunner.query(`ALTER TABLE "vehicle" DROP CONSTRAINT "FK_1d6a06d57340b9d7126bf3c8375"`)
    await queryRunner.query(`ALTER TABLE "parking_slot" DROP CONSTRAINT "FK_ff0e756ad82165a0a0d90095f40"`)
    await queryRunner.query(`ALTER TABLE "parking_slot" DROP CONSTRAINT "FK_767fc18880cba728634b8957900"`)
    await queryRunner.query(`ALTER TABLE "entry_point" DROP CONSTRAINT "FK_71464e0d4133f1f9ba5f660c96a"`)
    await queryRunner.query(`DROP TABLE "entry_point_to_parking_slot_distance"`)
    await queryRunner.query(`DROP TABLE "vehicle"`)
    await queryRunner.query(`DROP TYPE "public"."vehicle_size_enum"`)
    await queryRunner.query(`DROP TABLE "parking_slot"`)
    await queryRunner.query(`DROP TYPE "public"."parking_slot_type_enum"`)
    await queryRunner.query(`DROP TABLE "entry_point"`)
    await queryRunner.query(`DROP TABLE "parking_lot"`)
    await queryRunner.query(`DROP TABLE "user"`)
  }
}

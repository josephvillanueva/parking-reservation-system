import { ObjectType, Field, ID } from "type-graphql"
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  Relation,
  ManyToOne,
} from "typeorm"
import { calculateFee } from "../domain/fees"
import { VehicleSize } from "../domain/sizes"
import { MS_PER_HOUR } from "../domain/time"
import { numericColumn } from "../infrastructure/numericColumn"
import { EntryPoint } from "./EntryPoint"
import { ParkingLot } from "./ParkingLot"
import { ParkingSlot } from "./ParkingSlot"

/**
 * A vehicle and the billing state of its current or most recent stay. Billing
 * rules live in lib/serverless/domain/stay.ts; this class only maps columns.
 */
@ObjectType()
@Entity()
export class Vehicle {
  @Field(() => ID)
  @PrimaryGeneratedColumn()
  id!: number

  @Field(() => String)
  @Column("text", { unique: true })
  plateNumber!: string

  @Field(() => Number)
  @Column({
    type: "enum",
    enum: VehicleSize,
    default: VehicleSize.S,
  })
  size: VehicleSize = VehicleSize.S

  @Field(() => Date, { nullable: true })
  @Column({ type: "timestamptz" })
  checkInTime!: Date

  @Field(() => Date, { nullable: true })
  @Column({ type: "timestamptz", nullable: true })
  lastCheckInTime!: Date | null

  @Field(() => Date, { nullable: true })
  @Column({ type: "timestamptz", nullable: true })
  checkOutTime!: Date | null

  @Field(() => Number, { defaultValue: 0 })
  @Column({ type: "numeric", default: 0, transformer: numericColumn })
  hoursParked: number = 0

  @Field(() => ParkingSlot, { nullable: true })
  @OneToOne(() => ParkingSlot, (parkingSlot) => parkingSlot.vehicle)
  parkingSlot?: Relation<ParkingSlot> | null

  @Field(() => EntryPoint, { nullable: true })
  @ManyToOne(() => EntryPoint, (entryPoint) => entryPoint.vehicle)
  lastEntryPoint?: Relation<EntryPoint> | null

  @Field(() => ParkingLot, { nullable: true })
  @ManyToOne(() => ParkingLot, (parkingLot) => parkingLot.vehicleLastParked, {
    nullable: true,
  })
  lastParkingLot?: Relation<ParkingLot> | null

  @Field(() => Number, { nullable: true })
  @Column({ type: "numeric", nullable: true, transformer: numericColumn })
  lastBillPaid!: number | null

  @Field(() => Number, { defaultValue: 0 })
  @Column({ type: "numeric", default: 0, transformer: numericColumn })
  totalContinuousBill: number = 0

  @Field(() => Boolean, { defaultValue: false })
  @Column({ type: "boolean", default: false })
  isContinuousRate: boolean = false

  /**
   * Fee from the stay's check-in to its last check-out (or now), charged as a
   * new stay, or 0 when the slot relation is not loaded. Kept for API
   * compatibility; checkout uses `getFeeToPay`, which applies every rule.
   */
  @Field(() => Number, {
    deprecationReason: "Use getFeeToPay, which applies the continuous-stay rules.",
  })
  totalBill(): number {
    if (!this.parkingSlot) return 0
    const end = this.checkOutTime ?? new Date()
    const hours = Math.ceil(Math.abs(end.getTime() - this.checkInTime.getTime()) / MS_PER_HOUR)
    return calculateFee({ slotType: this.parkingSlot.type, hours, continuous: false })
  }
}

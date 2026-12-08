import { ObjectType, Field, ID } from "type-graphql"
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  Relation,
} from "typeorm"
import { numericColumn } from "../infrastructure/numericColumn"
import { EntryPoint } from "./EntryPoint"
import { ParkingSlot } from "./ParkingSlot"

@ObjectType()
@Entity()
export class EntryPointToParkingSlotDistance {
  @Field(() => ID)
  @PrimaryGeneratedColumn()
  id!: number

  @Field(() => Number)
  @Column("numeric", { transformer: numericColumn })
  distance!: number

  @Field(() => ParkingSlot)
  @ManyToOne(
    () => ParkingSlot,
    (parkingSlot) => parkingSlot.entryPointDistances
  )
  parkingSlot!: Relation<ParkingSlot>

  @Field(() => EntryPoint)
  @ManyToOne(() => EntryPoint, (entryPoint) => entryPoint.parkingSlotDistances)
  entryPoint!: Relation<EntryPoint>
}

import { Resolver, Arg, Authorized, Ctx, Query } from "type-graphql"
import { Vehicle } from "../../entities/Vehicle"
import type { GraphQLContext } from "../context"

@Resolver()
export class VehicleResolver {
  @Query(() => [Vehicle], { nullable: true })
  @Authorized()
  getVehicles(@Ctx() context: GraphQLContext): Promise<Vehicle[]> {
    return context.dataSource.getRepository(Vehicle).find({ relations: { parkingSlot: true } })
  }

  @Query(() => Vehicle, { nullable: true })
  @Authorized()
  getVehicleById(
    @Arg("id") id: number,
    @Ctx() context: GraphQLContext
  ): Promise<Vehicle | null> {
    return context.dataSource.getRepository(Vehicle).findOne({
      where: { id },
      relations: { parkingSlot: true },
    })
  }

  @Query(() => Vehicle, { nullable: true })
  @Authorized()
  getVehicleByPlateNumber(
    @Arg("plateNumber") plateNumber: string,
    @Ctx() context: GraphQLContext
  ): Promise<Vehicle | null> {
    return context.dataSource.getRepository(Vehicle).findOne({
      where: { plateNumber: plateNumber.trim() },
      relations: { parkingSlot: true },
    })
  }

  @Query(() => Number, { nullable: true })
  @Authorized()
  getFeeToPay(
    @Arg("id") id: number,
    @Arg("checkOutTime") checkOutTime: Date,
    @Ctx() context: GraphQLContext
  ): Promise<number> {
    return context.parking.quoteFee(id, checkOutTime)
  }
}

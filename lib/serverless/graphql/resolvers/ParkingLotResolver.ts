import { Resolver, Mutation, Arg, Authorized, Query, Field, ObjectType, Ctx } from "type-graphql"
import { isDomainError } from "../../domain/errors"
import { EntryPoint } from "../../entities/EntryPoint"
import { ParkingLot } from "../../entities/ParkingLot"
import { Vehicle } from "../../entities/Vehicle"
import { ParkArgs, ParkingLotArgs, UnparkArgs } from "../args/ParkingLotArgs"
import type { GraphQLContext } from "../context"

/**
 * Result of park and unpark. Business-rule failures (no free slot, invalid
 * times) come back as `errorMessage` so the UI can show them inline;
 * unexpected failures still surface as GraphQL errors.
 */
@ObjectType()
class ParkResponse {
  @Field({ nullable: true })
  errorMessage?: string

  @Field(() => Vehicle, { nullable: true })
  vehicle?: Vehicle | null
}

async function toParkResponse(
  context: GraphQLContext,
  command: () => Promise<number>
): Promise<ParkResponse> {
  let vehicleId: number
  try {
    vehicleId = await command()
  } catch (error) {
    if (isDomainError(error)) return { errorMessage: error.message }
    throw error
  }
  const vehicle = await context.dataSource.getRepository(Vehicle).findOne({
    where: { id: vehicleId },
    relations: { parkingSlot: true, lastEntryPoint: true },
  })
  return { vehicle }
}

@Resolver()
export class ParkingLotResolver {
  @Mutation(() => ParkingLot, { nullable: true })
  @Authorized()
  async createParkingLot(
    @Arg("args") { sCount, mCount, lCount, entryPointsCount }: ParkingLotArgs,
    @Ctx() context: GraphQLContext
  ): Promise<ParkingLot> {
    const id = await context.parking.createParkingLot({
      smallSlots: sCount,
      mediumSlots: mCount,
      largeSlots: lCount,
      entryPoints: entryPointsCount,
    })
    return context.dataSource.getRepository(ParkingLot).findOneOrFail({
      where: { id },
      relations: { parkingSlots: true, entryPoints: true },
    })
  }

  @Mutation(() => ParkResponse)
  @Authorized()
  park(@Arg("args") args: ParkArgs, @Ctx() context: GraphQLContext): Promise<ParkResponse> {
    return toParkResponse(context, () => context.parking.park(args))
  }

  @Mutation(() => ParkResponse)
  @Authorized()
  unpark(@Arg("args") args: UnparkArgs, @Ctx() context: GraphQLContext): Promise<ParkResponse> {
    return toParkResponse(context, () => context.parking.unpark(args))
  }

  @Query(() => [ParkingLot], { nullable: true })
  @Authorized()
  getParkingLots(@Ctx() context: GraphQLContext): Promise<ParkingLot[]> {
    return context.dataSource.getRepository(ParkingLot).find({
      relations: {
        parkingSlots: {
          vehicle: { lastEntryPoint: true },
          entryPointDistances: { entryPoint: true },
        },
      },
      order: {
        entryPoints: { name: "ASC" },
        id: "ASC",
      },
    })
  }

  @Query(() => ParkingLot, { nullable: true })
  @Authorized()
  getParkingLotById(
    @Arg("id") id: number,
    @Ctx() context: GraphQLContext
  ): Promise<ParkingLot | null> {
    return context.dataSource.getRepository(ParkingLot).findOne({
      where: { id },
      relations: {
        entryPoints: true,
        parkingSlots: {
          vehicle: { lastEntryPoint: true },
          entryPointDistances: { entryPoint: true },
        },
      },
      order: {
        entryPoints: { name: "ASC" },
        parkingSlots: {
          id: "ASC",
          entryPointDistances: { entryPoint: { name: "ASC" } },
        },
      },
    })
  }

  @Query(() => [EntryPoint], { nullable: true })
  @Authorized()
  getEntryPointsById(
    @Arg("id") id: number,
    @Ctx() context: GraphQLContext
  ): Promise<EntryPoint[]> {
    return context.dataSource.getRepository(EntryPoint).find({
      where: { parkingLot: { id } },
      order: { name: "ASC" },
    })
  }
}

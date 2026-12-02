/* eslint-disable no-empty */
import "reflect-metadata"
import { ApolloServer } from "@apollo/server"
import { startServerAndCreateNextHandler } from "@as-integrations/next"
import type { NextApiRequest, NextApiResponse } from "next"
import { buildSchema } from "type-graphql"

import { AppDataSource } from "../../../lib/serverless/utils/db"
import { ParkingLotResolver } from "../../../lib/serverless/graphql/resolvers/ParkingLotResolver"
import { VehicleResolver } from "../../../lib/serverless/graphql/resolvers/VehicleResolver"
import { UserResolver } from "../../../lib/serverless/graphql/resolvers/UserResolver"
import { getSessionUserId } from "../../../lib/serverless/utils/security"
import type { IContext } from "../../../lib/serverless/utils/types"

const apolloServer = new ApolloServer<IContext>({
  schema: await buildSchema({
    resolvers: [UserResolver, ParkingLotResolver, VehicleResolver],
    authChecker: ({ context }: { context: IContext }) => Boolean(context.userId),
  }),
  introspection: process.env.NODE_ENV !== "production",
  csrfPrevention: true,
})

const graphqlHandler = startServerAndCreateNextHandler<NextApiRequest, IContext>(apolloServer, {
  context: async (req, res) => {
    try {
      await AppDataSource.initialize()
    } catch (_) {}

    return {
      req,
      res,
      userId: await getSessionUserId(req, res),
    }
  },
})

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS")
    return res.status(204).end()
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS")
    return res.status(405).send("Method not allowed")
  }

  return graphqlHandler(req, res)
}
